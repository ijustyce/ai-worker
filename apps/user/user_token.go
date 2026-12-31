package user

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"ai-notes/system"
)

// tokenSecretKey 令牌签名密钥在 token_secrets 表中的键名。
const tokenSecretKey = "auth_token_secret"

const (
	// accessTokenTTL access 令牌的有效期。
	accessTokenTTL = 7 * 24 * time.Hour
	// refreshTokenTTL refresh 令牌的有效期。
	refreshTokenTTL = 30 * 24 * time.Hour
	// tokenRotationInterval access 令牌签发后超过该间隔即随响应下发新令牌。
	tokenRotationInterval = time.Hour
	// tokenRotationGrace 序列号轮换后的宽限期：期内旧 access 令牌仍放行一次，
	// 解决前端并发请求携带同一旧令牌时的竞态失败。
	tokenRotationGrace = time.Minute
)

// ContextKeyUser 当前登录用户在 gin 上下文中的键。
const ContextKeyUser = "auth.user"

// ContextKeyUserSession 当前请求的登录会话在 gin 上下文中的键。
const ContextKeyUserSession = "auth.user_session"

// 令牌类型。
const (
	tokenTypeAccess  = "access"
	tokenTypeRefresh = "refresh"
)

// tokenClaims 令牌载荷。SessionID 为登录会话（终端）标识，指向 user_sessions
// 表中一条记录：该设备令牌轮换后序列号提升，序列号更低的旧令牌在本设备失效，
// 其他设备的会话不受影响。PasswordChangedAt（Unix 秒）用于在密码修改后
// 使此前签发的全部令牌失效。
type tokenClaims struct {
	UserID            uint   `json:"uid"`
	Username          string `json:"username"`
	Type              string `json:"typ"`
	IssuedAt          int64  `json:"iat"`
	Serial            uint64 `json:"sid"`
	SessionID         string `json:"sd"`
	Nonce             string `json:"nonce"`
	ExpiresAt         int64  `json:"exp"`
	PasswordChangedAt int64  `json:"pca"`
}

// tokenSecret 令牌签名密钥，首次使用时从环境变量或数据库读取（并缓存于内存）。
var tokenSecret = sync.OnceValue(loadTokenSecret)

// loadTokenSecret 获取令牌签名密钥，优先级：
//  1. 环境变量 AUTH_TOKEN_SECRET；
//  2. 数据库 token_secrets 表中 key 为 tokenSecretKey 的记录。
//
// 数据库中不存在时随机生成并写入，确保后端重启后旧登录信息仍然有效。
func loadTokenSecret() []byte {
	if secret := os.Getenv("AUTH_TOKEN_SECRET"); secret != "" {
		return []byte(secret)
	}
	db, err := getDB()
	if err != nil {
		log.Printf("user: token secret unavailable: %v", err)
		return nil
	}
	var record tokenSecretRecord
	err = db.Where("key = ?", tokenSecretKey).First(&record).Error
	if err == nil && record.Value != "" {
		return []byte(record.Value)
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		log.Printf("user: load token secret: %v", err)
		return nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		log.Printf("user: generate token secret: %v", err)
	}
	secret := base64.RawURLEncoding.EncodeToString(buf)
	if err := db.Create(&tokenSecretRecord{Key: tokenSecretKey, Value: secret}).Error; err != nil {
		log.Printf("user: persist token secret: %v", err)
		return nil
	}
	log.Printf("user: token secret persisted to database (survives restart)")
	return []byte(secret)
}

// issueAccessToken 为用户签发 access 令牌，返回令牌字符串与过期时间（Unix 秒）。
func issueAccessToken(u *User, sessionID string, serial uint64) (string, int64) {
	return issueToken(u, tokenTypeAccess, accessTokenTTL, sessionID, serial)
}

// issueRefreshToken 为用户签发 refresh 令牌，返回令牌字符串与过期时间（Unix 秒）。
func issueRefreshToken(u *User, sessionID string, serial uint64) (string, int64) {
	return issueToken(u, tokenTypeRefresh, refreshTokenTTL, sessionID, serial)
}

// issueToken 按类型与有效期签发令牌，序列号取当前会话的值。
func issueToken(u *User, tokenType string, ttl time.Duration, sessionID string, serial uint64) (string, int64) {
	now := time.Now()
	expiresAt := now.Add(ttl).Unix()
	nonce := make([]byte, 8)
	if _, err := rand.Read(nonce); err != nil {
		// crypto/rand 在受支持平台上不会失败。
		log.Printf("user: generate token nonce: %v", err)
	}
	claims := tokenClaims{
		UserID:            u.ID,
		Username:          u.Username,
		Type:              tokenType,
		IssuedAt:          now.Unix(),
		Serial:            serial,
		SessionID:         sessionID,
		Nonce:             base64.RawURLEncoding.EncodeToString(nonce),
		ExpiresAt:         expiresAt,
		PasswordChangedAt: u.PasswordChangedAt.Unix(),
	}
	payload, err := json.Marshal(claims)
	if err != nil {
		// claims 均为可序列化字段，实际不会出错。
		return "", expiresAt
	}
	body := base64.RawURLEncoding.EncodeToString(payload)
	return body + "." + sign(body), expiresAt
}

// sign 计算 payload 的 HMAC-SHA256 签名（base64url 编码）。
func sign(payload string) string {
	mac := hmac.New(sha256.New, tokenSecret())
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// parseToken 校验令牌签名、有效期与类型，返回载荷。
func parseToken(token, wantType string) (*tokenClaims, error) {
	body, sig, ok := strings.Cut(token, ".")
	if !ok || body == "" || sig == "" {
		return nil, errors.New("malformed token")
	}
	want, err := base64.RawURLEncoding.DecodeString(sig)
	if err != nil {
		return nil, errors.New("invalid token")
	}
	mac := hmac.New(sha256.New, tokenSecret())
	mac.Write([]byte(body))
	if !hmac.Equal(mac.Sum(nil), want) {
		return nil, errors.New("invalid token")
	}
	payload, err := base64.RawURLEncoding.DecodeString(body)
	if err != nil {
		return nil, errors.New("malformed token")
	}
	var claims tokenClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return nil, errors.New("malformed token")
	}
	if claims.Type != wantType {
		return nil, errors.New("invalid token type")
	}
	if claims.UserID == 0 || claims.ExpiresAt <= time.Now().Unix() {
		return nil, errors.New("token expired")
	}
	return &claims, nil
}

// bearerToken 从 Authorization: Bearer 头提取令牌，缺失时返回错误。
func bearerToken(header string) (string, bool) {
	token, ok := strings.CutPrefix(header, "Bearer ")
	if !ok {
		return "", false
	}
	token = strings.TrimSpace(token)
	if token == "" {
		return "", false
	}
	return token, true
}

// newSessionID 生成随机会话标识（base64url 编码，24 个字符）。
func newSessionID() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// createDeviceSession 新增一条登录会话（终端）记录：登录 IP、User-Agent、
// 登录时间，并返回该会话；签发令牌时绑定其 SessionID。
func createDeviceSession(db *gorm.DB, userID uint, ip, userAgent string) (*UserSession, error) {
	sessionID, err := newSessionID()
	if err != nil {
		return nil, err
	}
	now := time.Now()
	s := UserSession{
		UserID:    userID,
		SessionID: sessionID,
		IP:        ip,
		UserAgent: userAgent,
		LoginAt:   now,
		LastSeen:  now,
	}
	if err := db.Create(&s).Error; err != nil {
		return nil, err
	}
	return &s, nil
}

// CurrentUserSession 返回中间件写入上下文的当前请求登录会话，未登录时为 nil。
func CurrentUserSession(c *gin.Context) *UserSession {
	if v, ok := c.Get(ContextKeyUserSession); ok {
		if s, ok := v.(*UserSession); ok {
			return s
		}
	}
	return nil
}

// AuthMiddleware 校验 Authorization: Bearer access 令牌，加载对应用户与登录会话
// （终端）并写入上下文；校验失败返回 401。密码修改后旧令牌因 PasswordChangedAt
// 不一致而失效（影响所有设备）；本设备序列号低于会话当前序列号的令牌视为已吊销，
// 其他设备的会话不受影响。
// access 令牌签发超过 tokenRotationInterval 后，响应头携带新签发的
// access + refresh 令牌，供前端换发并激活；旧令牌（含 refresh）在本设备失效。
func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		token, ok := bearerToken(header)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "authorization required"})
			return
		}
		claims, err := parseToken(token, tokenTypeAccess)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
			return
		}
		db, err := getDB()
		if err != nil {
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
			return
		}
		var u User
		if err := db.First(&u, claims.UserID).Error; err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
			return
		}
		if u.PasswordChangedAt.Unix() != claims.PasswordChangedAt {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token invalidated by password change"})
			return
		}
		// 令牌绑定的登录会话（终端）：记录不存在即视为已吊销。
		var s UserSession
		err = db.Where("session_id = ? AND user_id = ?", claims.SessionID, claims.UserID).First(&s).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token revoked"})
			return
		}
		if err != nil {
			respondErr(c, err)
			return
		}

		serialRevoked := false
		if claims.Serial < s.Serial {
			// 宽限期：序列号轮换后 tokenRotationGrace 内，旧 access 令牌仍放行一次，
			// 避免前端并发请求中第二个旧令牌请求失败；宽限期内不再重复轮换。
			inGrace := claims.Serial == s.Serial-1 &&
				!s.SerialRotatedAt.IsZero() &&
				time.Since(s.SerialRotatedAt) <= tokenRotationGrace
			if !inGrace {
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token revoked"})
				return
			}
			serialRevoked = true
		}
		// 前端携带来新会话序列号的令牌即视为激活：提升本设备序列号并吊销旧令牌。
		if claims.Serial > s.Serial {
			if err := db.Model(&s).Update("serial", claims.Serial).Error; err != nil {
				respondErr(c, err)
				return
			}
			s.Serial = claims.Serial
		}

		// access 令牌生成超过 1 小时：随响应下发新的 access + refresh 令牌。
		// 新令牌使用更高的会话序列号并立即持久化到数据库，使本设备旧 access 与
		// 旧 refresh 令牌同时失效，避免持续使用时发散，也压缩 refresh
		// 令牌泄露后的可用窗口。宽限期内的旧令牌不再触发轮换。
		// 并发请求可能同时进入此分支，用条件更新（CAS）保证序列号只提升一次，
		// 未命中的请求不重复签发新令牌。
		if !serialRevoked && time.Now().Unix()-claims.IssuedAt > int64(tokenRotationInterval.Seconds()) {
			res := db.Model(&s).
				Where("serial = ?", s.Serial).
				Updates(map[string]interface{}{
					"serial":            s.Serial + 1,
					"serial_rotated_at": time.Now(),
					"last_seen":         time.Now(),
				})
			if res.Error != nil {
				respondErr(c, res.Error)
				return
			}
			if res.RowsAffected > 0 {
				s.Serial++
				s.SerialRotatedAt = time.Now()
				newAccess, newAccessExp := issueAccessToken(&u, s.SessionID, s.Serial)
				newRefresh, newRefreshExp := issueRefreshToken(&u, s.SessionID, s.Serial)
				c.Header("X-Access-Token", newAccess)
				c.Header("X-Access-Token-Expires-At", strconv.FormatInt(newAccessExp, 10))
				c.Header("X-Refresh-Token", newRefresh)
				c.Header("X-Refresh-Token-Expires-At", strconv.FormatInt(newRefreshExp, 10))
			}
		} else {
			db.Model(&s).Update("last_seen", time.Now())
		}

		c.Set(system.CtxKeyUserID, strconv.FormatUint(uint64(u.ID), 10))
		c.Set(ContextKeyUser, &u)
		c.Set(ContextKeyUserSession, &s)
		c.Next()
	}
}

// CurrentUser 返回中间件写入上下文的当前用户，未登录时为 nil。
func CurrentUser(c *gin.Context) *User {
	if v, ok := c.Get(ContextKeyUser); ok {
		if u, ok := v.(*User); ok {
			return u
		}
	}
	return nil
}
