package system

import (
	"errors"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
)

// Setting 系统配置项，按用户隔离，(user_id, key) 唯一。
type Setting struct {
	ID     uint   `json:"id"`
	UserID string `json:"userId" gorm:"type:varchar(100);not null;uniqueIndex:idx_user_key,priority:1"`
	Key    string `json:"key" gorm:"type:varchar(100);not null;uniqueIndex:idx_user_key,priority:2"`
	Value  string `json:"value" gorm:"type:text"`
}

// KeyCurrentSpace 当前选中工作区在配置表中的键，值为工作区 ID 字符串。
const KeyCurrentSpace = "currentSpace"

// defaultUserID 无登录信息（如本地调试直接调用接口）时使用的默认用户。
const defaultUserID = "default"

// CtxKeyUserID 登录中间件写入 gin 上下文的当前用户 ID 键（十进制字符串）。
// 由 user 包在鉴权通过后设置；system 包读取该键以避免反向依赖 user 包。
const CtxKeyUserID = "auth.user_id"

var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

// ResetDBForTest 重置包级数据库缓存，供其他包的测试在每个用例前切换到独立的临时库。
func ResetDBForTest() {
	dbOnce = sync.Once{}
	db = nil
	dbErr = nil
}

// getDB 按环境变量惰性建立数据库连接，并在首次使用时迁移表结构。
func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		var err error
		db, err = appdb.OpenFromEnv()
		if err != nil {
			dbErr = err
			return
		}
		dbErr = db.AutoMigrate(&Setting{})
	})
	return db, dbErr
}

// CurrentUserID 解析当前用户 ID：优先取登录中间件写入上下文的用户 ID，
// 其次回退到请求头 X-User-ID（本地调试），最后回退为默认用户。
func CurrentUserID(c *gin.Context) string {
	if v, ok := c.Get(CtxKeyUserID); ok {
		if uid, ok := v.(string); ok && uid != "" {
			return uid
		}
	}
	if uid := c.GetHeader("X-User-ID"); uid != "" {
		return uid
	}
	return defaultUserID
}

// GetSetting 读取一条配置，未设置时返回 (nil, nil)。供其他业务包复用。
func GetSetting(userID, key string) (*Setting, error) {
	db, err := getDB()
	if err != nil {
		return nil, err
	}
	var s Setting
	err = db.Where("user_id = ? AND key = ?", userID, key).First(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

// SetSetting 写入或更新一条配置并返回最新值。供其他业务包复用。
func SetSetting(userID, key, value string) (*Setting, error) {
	s, err := GetSetting(userID, key)
	if err != nil {
		return nil, err
	}
	db, err := getDB()
	if err != nil {
		return nil, err
	}
	if s == nil {
		s = &Setting{UserID: userID, Key: key, Value: value}
		if err := db.Create(s).Error; err != nil {
			return nil, err
		}
		return s, nil
	}
	if err := db.Model(s).Update("value", value).Error; err != nil {
		return nil, err
	}
	s.Value = value
	return s, nil
}

// DeleteSetting 删除一条配置，不存在时静默忽略。供其他业务包复用。
func DeleteSetting(userID, key string) error {
	db, err := getDB()
	if err != nil {
		return err
	}
	return db.Where("user_id = ? AND key = ?", userID, key).Delete(&Setting{}).Error
}

// respondErr 数据库错误统一返回 500。
func respondErr(c *gin.Context, err error) {
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
