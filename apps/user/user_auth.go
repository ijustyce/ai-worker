package user

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// login 登录：account 为用户名或邮箱，二者均可登录。
// POST /api/user/login  body: {"account": "admin", "password": "admin123"}
func login(c *gin.Context) {
	var req struct {
		Account  string `json:"account"`
		Username string `json:"username"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	account := strings.TrimSpace(firstNonEmpty(req.Account, req.Username, req.Email))
	if account == "" || req.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "account and password are required"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	u, err := findByAccount(db, account)
	if err != nil {
		respondErr(c, err)
		return
	}
	// 用户不存在与密码错误返回相同提示，避免暴露账户是否存在。
	if u == nil || !checkPassword(u.Password, req.Password) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid account or password"})
		return
	}
	// 记录本次登录的终端（IP、UA、登录时间），令牌绑定该会话，
	// 多设备各自独立刷新与吊销，互不覆盖。
	s, err := createDeviceSession(db, u.ID, c.ClientIP(), c.GetHeader("User-Agent"))
	if err != nil {
		respondErr(c, err)
		return
	}
	respondSession(c, http.StatusOK, u, s.SessionID, 0)
}

// register 注册新用户（用户名、邮箱、密码），成功后直接返回登录会话。
// POST /api/user/register  body: {"username": "...", "email": "...", "password": "..."}
func register(c *gin.Context) {
	var req struct {
		Username string `json:"username"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if err := validateUsername(req.Username); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := validateEmail(req.Email); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := validatePassword(req.Password); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var count int64
	if err := db.Model(&User{}).
		Where("username = ? OR email = ?", req.Username, req.Email).
		Count(&count).Error; err != nil {
		respondErr(c, err)
		return
	}
	if count > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "username or email already exists"})
		return
	}
	hash, err := hashPassword(req.Password)
	if err != nil {
		respondErr(c, err)
		return
	}
	u := User{
		Username: req.Username,
		Email:    req.Email,
		Password: hash,
		Role:     RoleUser,
		Language: LanguageChinese,
	}
	if err := db.Create(&u).Error; err != nil {
		respondErr(c, err)
		return
	}
	s, err := createDeviceSession(db, u.ID, c.ClientIP(), c.GetHeader("User-Agent"))
	if err != nil {
		respondErr(c, err)
		return
	}
	respondSession(c, http.StatusCreated, &u, s.SessionID, 0)
}

// currentUser 返回当前登录用户。GET /api/user/me（需登录）
func currentUser(c *gin.Context) {
	u := CurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": u})
}

// updateAccount 修改当前用户的账号名、昵称、邮箱和界面语言。
// PUT /api/user/account body: {"account": "...", "displayName": "...", "email": "...", "language": "zh|en"}（需登录）
func updateAccount(c *gin.Context) {
	var req struct {
		Account     string `json:"account"`
		DisplayName string `json:"displayName"`
		Email       string `json:"email"`
		Language    string `json:"language"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	req.Account = strings.TrimSpace(req.Account)
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if req.Account == "" || req.Email == "" || req.Language == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "account, email and language are required"})
		return
	}
	if err := validateUsername(req.Account); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := validateDisplayName(req.DisplayName); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := validateEmail(req.Email); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := validateLanguage(req.Language); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	u := CurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}

	// 允许保留当前用户正在使用的账号或邮箱，只拒绝与其他用户重复。
	var count int64
	if err := db.Model(&User{}).
		Where("(username = ? OR email = ?) AND id <> ?", req.Account, req.Email, u.ID).
		Count(&count).Error; err != nil {
		respondErr(c, err)
		return
	}
	if count > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "account or email already exists"})
		return
	}

	if err := db.Model(u).Updates(map[string]any{
		"username":      req.Account,
		"display_name":  req.DisplayName,
		"email":         req.Email,
		"language":      req.Language,
	}).Error; err != nil {
		respondErr(c, err)
		return
	}
	u.Username = req.Account
	u.DisplayName = req.DisplayName
	u.Email = req.Email
	u.Language = req.Language
	s := CurrentUserSession(c)
	if s == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	respondSession(c, http.StatusOK, u, s.SessionID, s.Serial)
}

// changePassword 修改当前用户密码：校验旧密码后写入新密码。
// 密码修改后旧令牌立即失效，响应中返回新令牌以保持当前会话。
// PUT /api/user/password  body: {"oldPassword": "...", "newPassword": "..."}（需登录）
func changePassword(c *gin.Context) {
	var req struct {
		OldPassword string `json:"oldPassword"`
		NewPassword string `json:"newPassword"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.OldPassword == "" || req.NewPassword == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "oldPassword and newPassword are required"})
		return
	}
	if err := validatePassword(req.NewPassword); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	u := CurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	if !checkPassword(u.Password, req.OldPassword) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "old password is incorrect"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	hash, err := hashPassword(req.NewPassword)
	if err != nil {
		respondErr(c, err)
		return
	}
	now := time.Now()
	if err := db.Model(u).Updates(map[string]any{
		"password":            hash,
		"password_changed_at": now,
	}).Error; err != nil {
		respondErr(c, err)
		return
	}
	u.Password = hash
	u.PasswordChangedAt = now
	s := CurrentUserSession(c)
	if s == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	respondSession(c, http.StatusOK, u, s.SessionID, s.Serial)
}

// refreshSession 使用 refresh 令牌换发新的 access + refresh 令牌。
// POST /api/user/refresh  header: Authorization: Bearer <refresh token>
// refresh 令牌无效或已过期时返回 401，前端据此清除会话并跳转登录页。
func refreshSession(c *gin.Context) {
	header := c.GetHeader("Authorization")
	token, ok := bearerToken(header)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "refresh token required"})
		return
	}
	claims, err := parseToken(token, tokenTypeRefresh)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid refresh token"})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var u User
	if err := db.First(&u, claims.UserID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found"})
		return
	}
	if u.PasswordChangedAt.Unix() != claims.PasswordChangedAt {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "session invalidated by password change"})
		return
	}
	// 序列号校验：低于当前值的 refresh 令牌已被吊销；上一代令牌在宽限期内仍可用。
	// 序列号挂在登录会话（终端）上，每台设备独立，互不影响。
	var s UserSession
	err = db.Where("session_id = ? AND user_id = ?", claims.SessionID, claims.UserID).First(&s).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "refresh token revoked"})
		return
	}
	if err != nil {
		respondErr(c, err)
		return
	}
	if claims.Serial < s.Serial {
		inGrace := claims.Serial == s.Serial-1 &&
			!s.SerialRotatedAt.IsZero() &&
			time.Since(s.SerialRotatedAt) <= tokenRotationGrace
		if !inGrace {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "refresh token revoked"})
			return
		}
	}
	respondSession(c, http.StatusOK, &u, s.SessionID, s.Serial)
}

// listSessions 返回当前用户的登录设备列表（IP、UA、登录时间、最近活跃时间），
// 并标记当前请求所使用的会话。GET /api/user/sessions（需登录）
func listSessions(c *gin.Context) {
	u := CurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var sessions []UserSession
	if err := db.Where("user_id = ?", u.ID).
		Order("last_seen DESC").Find(&sessions).Error; err != nil {
		respondErr(c, err)
		return
	}
	current := CurrentUserSession(c)
	type deviceView struct {
		UserSession
		Current bool `json:"current"`
	}
	views := make([]deviceView, 0, len(sessions))
	for _, s := range sessions {
		views = append(views, deviceView{
			UserSession: s,
			Current:     s.SessionID == current.SessionID,
		})
	}
	c.JSON(http.StatusOK, gin.H{"data": views})
}

// revokeSession 踢下线指定登录设备：删除对应会话记录，该设备的令牌立即失效。
// DELETE /api/user/sessions/:id（需登录，仅能吊销自己的会话）
func revokeSession(c *gin.Context) {
	u := CurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	id := c.Param("id")
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Where("id = ? AND user_id = ?", id, u.ID).Delete(&UserSession{})
	if res.Error != nil {
		respondErr(c, res.Error)
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "session revoked"})
}

// respondSession 返回登录会话：
// access 令牌（7 天）、refresh 令牌（30 天）、过期时间（Unix 秒）与用户信息。
// 新签发的令牌绑定给定登录会话（终端），序列号用于本设备旧令牌的吊销。
func respondSession(c *gin.Context, status int, u *User, sessionID string, serial uint64) {
	accessToken, expiresAt := issueAccessToken(u, sessionID, serial)
	refreshToken, refreshTokenExpiresAt := issueRefreshToken(u, sessionID, serial)
	c.JSON(status, gin.H{"data": gin.H{
		"accessToken":           accessToken,
		"expiresAt":             expiresAt,
		"refreshToken":          refreshToken,
		"refreshTokenExpiresAt": refreshTokenExpiresAt,
		"user":                  u,
	}})
}

// firstNonEmpty 返回第一个非空字符串。
func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
