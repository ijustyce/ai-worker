// Package user 提供用户系统：初始管理员创建、登录（用户名或邮箱）、
// 注册、当前用户查询与密码修改。
package user

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
)

// tokenSecretRecord 令牌签名密钥的持久化记录（键值对）。
type tokenSecretRecord struct {
	Key   string `gorm:"primaryKey;type:varchar(100)"`
	Value string `gorm:"type:varchar(255);not null"`
}

// User 系统用户。用户名与邮箱均可用于登录，密码以 bcrypt 哈希存储。
type User struct {
	ID          uint      `json:"id"`
	Username    string    `json:"username" gorm:"type:varchar(100);not null;uniqueIndex"`
	DisplayName string    `json:"displayName" gorm:"type:varchar(100)"`
	Email       string    `json:"email" gorm:"type:varchar(255);not null;uniqueIndex"`
	Password    string    `json:"-" gorm:"type:varchar(255);not null"`
	Role        string    `json:"role" gorm:"type:varchar(50);not null;default:user"`
	Language    string    `json:"language" gorm:"type:varchar(10);not null;default:zh"`
	PasswordChangedAt time.Time `json:"-" gorm:"column:password_changed_at"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

// UserSession 用户登录会话（终端）记录：一次登录对应一条，记录登录 IP、
// User-Agent 与登录时间。Serial 为该设备独立的令牌序列号：本设备令牌轮换后
// 序列号提升，序列号更低的旧令牌在本设备上失效；其他设备的会话不受影响。
type UserSession struct {
	ID        uint      `json:"id"`
	UserID    uint      `json:"-" gorm:"index"`
	SessionID string    `json:"-" gorm:"type:varchar(64);uniqueIndex"`
	IP        string    `json:"ip" gorm:"type:varchar(100)"`
	UserAgent string    `json:"userAgent" gorm:"type:varchar(255)"`
	LoginAt   time.Time `json:"loginAt"`
	LastSeen  time.Time `json:"lastSeen"`
	Serial    uint64    `json:"-" gorm:"not null;default:0"`
	// SerialRotatedAt 记录序列号最后一次轮换时间，
	// 用于轮换后短宽限期内放行旧令牌（解决并发请求竞态）。
	SerialRotatedAt time.Time `json:"-"`
}

// 角色常量。
const (
	RoleAdmin = "admin"
	RoleUser  = "user"
)

// 初始管理员的默认凭据，可通过环境变量 ADMIN_NAME、ADMIN_PASSWORD、ADMIN_EMAIL 覆盖。
const (
	defaultAdminName     = "admin"
	defaultAdminPassword = "admin123"
	defaultAdminEmail    = "admin@example.com"
)

// 用户名与密码的校验规则。
const (
	MinUsernameLength = 3
	MaxUsernameLength = 50
	MinPasswordLength = 8
	LanguageChinese   = "zh"
	LanguageEnglish   = "en"
)

var emailRegexp = regexp.MustCompile(`^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$`)

var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

// getDB 按环境变量惰性建立数据库连接，并在首次使用时迁移表结构、创建初始管理员。
func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		var err error
		db, err = appdb.OpenFromEnv()
		if err != nil {
			dbErr = err
			return
		}
		if err := db.AutoMigrate(&User{}, &UserSession{}, &tokenSecretRecord{}); err != nil {
			dbErr = err
			return
		}
		dbErr = seedInitialUser(db)
	})
	return db, dbErr
}

// adminCredentialsFromEnv 读取初始管理员凭据：ADMIN_NAME、ADMIN_PASSWORD、ADMIN_EMAIL。
// 未设置时回退为默认值 admin / admin123 / admin@example.com。
func adminCredentialsFromEnv() (name, password, email string) {
	name = strings.TrimSpace(os.Getenv("ADMIN_NAME"))
	if name == "" {
		name = defaultAdminName
	}
	password = os.Getenv("ADMIN_PASSWORD")
	if password == "" {
		password = defaultAdminPassword
	}
	email = strings.TrimSpace(os.Getenv("ADMIN_EMAIL"))
	if email == "" {
		email = defaultAdminEmail
	}
	return name, password, email
}

// seedInitialUser 在用户表为空时创建初始管理员；已有用户时不做任何改动，
// 因此重启或修改环境变量不会重置既有账户的密码。
func seedInitialUser(db *gorm.DB) error {
	var count int64
	if err := db.Model(&User{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	name, password, email := adminCredentialsFromEnv()
	hash, err := hashPassword(password)
	if err != nil {
		return err
	}
	admin := User{
		Username: name,
		Email:    email,
		Password: hash,
		Role:     RoleAdmin,
		Language: LanguageChinese,
	}
	return db.Create(&admin).Error
}

// hashPassword 使用 bcrypt 生成密码哈希。
func hashPassword(plain string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(plain), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// checkPassword 验证明文密码与哈希是否匹配。
func checkPassword(hash, plain string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(plain)) == nil
}

// findByAccount 按用户名或邮箱查找用户，不存在时返回 (nil, nil)。
func findByAccount(db *gorm.DB, account string) (*User, error) {
	var u User
	err := db.Where("username = ? OR email = ?", account, account).First(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// validateUsername 校验用户名：去除首尾空格后长度需在 MinUsernameLength 与
// MaxUsernameLength 之间（按字符数计）。
func validateUsername(s string) error {
	n := utf8.RuneCountInString(s)
	if n < MinUsernameLength || n > MaxUsernameLength {
		return fmt.Errorf("username must be %d-%d characters", MinUsernameLength, MaxUsernameLength)
	}
	return nil
}

// validateDisplayName 校验昵称：去除首尾空格后长度不超过 MaxUsernameLength。
func validateDisplayName(s string) error {
	n := utf8.RuneCountInString(s)
	if n > MaxUsernameLength {
		return fmt.Errorf("display name must not be longer than %d characters", MaxUsernameLength)
	}
	return nil
}

// validateEmail 校验邮箱格式。
func validateEmail(s string) error {
	if !emailRegexp.MatchString(s) {
		return errors.New("invalid email address")
	}
	return nil
}

// validateLanguage 校验界面语言仅支持中文或英文。
func validateLanguage(s string) error {
	if s != LanguageChinese && s != LanguageEnglish {
		return fmt.Errorf("language must be %q or %q", LanguageChinese, LanguageEnglish)
	}
	return nil
}

// validatePassword 校验密码长度不低于 MinPasswordLength。
func validatePassword(s string) error {
	if len(s) < MinPasswordLength {
		return fmt.Errorf("password must be at least %d characters", MinPasswordLength)
	}
	return nil
}

// respondErr 数据库错误统一返回 500。
func respondErr(c *gin.Context, err error) {
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
