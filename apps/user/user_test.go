package user

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// setupRouter 用临时 SQLite 文件初始化路由，并设置初始管理员环境变量。
// dbOnce 是包级 sync.Once，涉及数据库的用例集中在一个测试函数内完成。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "user.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	t.Setenv("ADMIN_NAME", "rootadmin")
	t.Setenv("ADMIN_PASSWORD", "rootpass123")
	t.Setenv("ADMIN_EMAIL", "root@example.com")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Handler(r.Group("/api/user"))
	return r
}

func doJSON(t *testing.T, r *gin.Engine, method, path string, body any, token string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// decodeSession 解码登录/注册/改密/刷新响应中的 data（accessToken、expiresAt、refreshToken、user）。
func decodeSession(t *testing.T, w *httptest.ResponseRecorder) (string, map[string]any) {
	t.Helper()
	var resp struct {
		Data struct {
			AccessToken string         `json:"accessToken"`
			User        map[string]any `json:"user"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode session %q: %v", w.Body.String(), err)
	}
	if resp.Data.AccessToken == "" {
		t.Fatalf("session response missing accessToken: %s", w.Body.String())
	}
	return resp.Data.AccessToken, resp.Data.User
}

// decodeRefreshToken 解码会话响应中的 refreshToken。
func decodeRefreshToken(t *testing.T, w *httptest.ResponseRecorder) string {
	t.Helper()
	var resp struct {
		Data struct {
			RefreshToken string `json:"refreshToken"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode session %q: %v", w.Body.String(), err)
	}
	if resp.Data.RefreshToken == "" {
		t.Fatalf("session response missing refreshToken: %s", w.Body.String())
	}
	return resp.Data.RefreshToken
}

func TestAdminCredentialsFromEnv(t *testing.T) {
	// 未设置环境变量时使用默认凭据。
	t.Setenv("ADMIN_NAME", "")
	t.Setenv("ADMIN_PASSWORD", "")
	t.Setenv("ADMIN_EMAIL", "")
	if name, password, email := adminCredentialsFromEnv(); name != "admin" || password != "admin123" || email != "admin@example.com" {
		t.Fatalf("default credentials = %q/%q/%q", name, password, email)
	}

	// 环境变量覆盖默认值。
	t.Setenv("ADMIN_NAME", "boss")
	t.Setenv("ADMIN_PASSWORD", "s3cret-pass")
	t.Setenv("ADMIN_EMAIL", "boss@example.com")
	if name, password, email := adminCredentialsFromEnv(); name != "boss" || password != "s3cret-pass" || email != "boss@example.com" {
		t.Fatalf("env credentials = %q/%q/%q", name, password, email)
	}
}

func TestUserSystem(t *testing.T) {
	r := setupRouter(t)

	// 初始管理员由环境变量创建，可用用户名登录。
	w := doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin", "password": "rootpass123"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("login by username: status = %d, body = %s", w.Code, w.Body.String())
	}
	adminToken, admin := decodeSession(t, w)
	if admin["username"] != "rootadmin" || admin["role"] != "admin" {
		t.Fatalf("login: unexpected user %v", admin)
	}
	if _, ok := admin["password"]; ok {
		t.Fatalf("login: password must not be exposed: %v", admin)
	}

	// 同一账户也可用邮箱登录。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "root@example.com", "password": "rootpass123"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("login by email: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 兼容 username/email 字段形式。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"username": "rootadmin", "password": "rootpass123"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("login by username field: status = %d", w.Code)
	}

	// 密码错误与账户不存在均返回 401 且提示一致。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin", "password": "wrongpass1"}, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("login wrong password: status = %d", w.Code)
	}
	wrongPass := w.Body.String()
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "nobody", "password": "wrongpass1"}, "")
	if w.Code != http.StatusUnauthorized || w.Body.String() != wrongPass {
		t.Fatalf("login unknown account: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 缺少参数返回 400。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin"}, "")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("login missing password: status = %d", w.Code)
	}

	// /me：无令牌、伪造令牌均 401；有效令牌返回当前用户。
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("me without token: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, "not.a.token")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("me with garbage token: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, adminToken)
	if w.Code != http.StatusOK {
		t.Fatalf("me: status = %d, body = %s", w.Code, w.Body.String())
	}
	if !strings.Contains(w.Body.String(), `"username":"rootadmin"`) {
		t.Fatalf("me: unexpected body %s", w.Body.String())
	}

	// 注册：参数校验。
	for name, body := range map[string]map[string]string{
		"short username":   {"username": "ab", "email": "ab@example.com", "password": "password1"},
		"invalid email":    {"username": "alice", "email": "not-an-email", "password": "password1"},
		"short password":   {"username": "alice", "email": "alice@example.com", "password": "1234567"},
		"missing username": {"email": "alice@example.com", "password": "password1"},
	} {
		w = doJSON(t, r, http.MethodPost, "/api/user/register", body, "")
		if w.Code != http.StatusBadRequest {
			t.Fatalf("register %s: status = %d, body = %s", name, w.Code, w.Body.String())
		}
	}

	// 注册成功：返回会话，角色为 user。
	w = doJSON(t, r, http.MethodPost, "/api/user/register",
		map[string]string{"username": "alice", "email": "Alice@Example.com", "password": "password1"}, "")
	if w.Code != http.StatusCreated {
		t.Fatalf("register: status = %d, body = %s", w.Code, w.Body.String())
	}
	aliceToken, alice := decodeSession(t, w)
	if alice["role"] != "user" || alice["email"] != "alice@example.com" || alice["language"] != "zh" {
		t.Fatalf("register: unexpected user %v", alice)
	}

	// 用户名或邮箱重复返回 409。
	w = doJSON(t, r, http.MethodPost, "/api/user/register",
		map[string]string{"username": "alice", "email": "other@example.com", "password": "password1"}, "")
	if w.Code != http.StatusConflict {
		t.Fatalf("register duplicate username: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/user/register",
		map[string]string{"username": "bob", "email": "alice@example.com", "password": "password1"}, "")
	if w.Code != http.StatusConflict {
		t.Fatalf("register duplicate email: status = %d", w.Code)
	}

	// 新用户可用邮箱登录。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "alice@example.com", "password": "password1"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("login new user by email: status = %d", w.Code)
	}

	// 修改账号信息：未登录、参数无效或与其他用户重复时不保存。
	w = doJSON(t, r, http.MethodPut, "/api/user/account",
		map[string]string{"account": "alice2", "email": "alice2@example.com", "language": "en"}, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("update account without token: status = %d", w.Code)
	}
	for name, body := range map[string]map[string]string{
		"missing fields":       {"account": "alice2"},
		"short account":        {"account": "a", "email": "alice2@example.com", "language": "en"},
		"invalid email":        {"account": "alice2", "email": "not-an-email", "language": "en"},
		"unsupported language": {"account": "alice2", "email": "alice2@example.com", "language": "fr"},
	} {
		w = doJSON(t, r, http.MethodPut, "/api/user/account", body, aliceToken)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("update account %s: status = %d, body = %s", name, w.Code, w.Body.String())
		}
	}
	w = doJSON(t, r, http.MethodPut, "/api/user/account",
		map[string]string{"account": "rootadmin", "email": "alice2@example.com", "language": "en"}, aliceToken)
	if w.Code != http.StatusConflict {
		t.Fatalf("update duplicate account: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodPut, "/api/user/account",
		map[string]string{"account": "alice2", "email": "root@example.com", "language": "en"}, aliceToken)
	if w.Code != http.StatusConflict {
		t.Fatalf("update duplicate email: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 保存成功：账号、邮箱和语言一起更新，换发令牌并持久化到当前用户。
	w = doJSON(t, r, http.MethodPut, "/api/user/account",
		map[string]string{"account": "alice-new", "email": "Alice-New@Example.com", "language": "en"}, aliceToken)
	if w.Code != http.StatusOK {
		t.Fatalf("update account: status = %d, body = %s", w.Code, w.Body.String())
	}
	accountToken, accountUser := decodeSession(t, w)
	if accountUser["username"] != "alice-new" ||
		accountUser["email"] != "alice-new@example.com" ||
		accountUser["language"] != "en" || accountUser["role"] != "user" {
		t.Fatalf("update account: unexpected user %v", accountUser)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, accountToken)
	if w.Code != http.StatusOK ||
		!strings.Contains(w.Body.String(), `"username":"alice-new"`) ||
		!strings.Contains(w.Body.String(), `"email":"alice-new@example.com"`) ||
		!strings.Contains(w.Body.String(), `"language":"en"`) {
		t.Fatalf("me after update: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 新账号和邮箱均可登录，旧账号和旧邮箱不再有效；语言偏好也可从会话恢复。
	for _, account := range []string{"alice-new", "alice-new@example.com"} {
		w = doJSON(t, r, http.MethodPost, "/api/user/login",
			map[string]string{"account": account, "password": "password1"}, "")
		if w.Code != http.StatusOK {
			t.Fatalf("login after update by %q: status = %d", account, w.Code)
		}
		_, updated := decodeSession(t, w)
		if updated["language"] != "en" {
			t.Fatalf("login after update by %q: unexpected language %v", account, updated["language"])
		}
	}
	for _, account := range []string{"alice", "alice@example.com"} {
		w = doJSON(t, r, http.MethodPost, "/api/user/login",
			map[string]string{"account": account, "password": "password1"}, "")
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("login with old account %q: status = %d", account, w.Code)
		}
	}

	// 修改密码：缺少参数、新密码过短、旧密码错误均返回 400。
	w = doJSON(t, r, http.MethodPut, "/api/user/password",
		map[string]string{"oldPassword": "password1"}, aliceToken)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("change missing newPassword: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPut, "/api/user/password",
		map[string]string{"oldPassword": "password1", "newPassword": "1234567"}, aliceToken)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("change short newPassword: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPut, "/api/user/password",
		map[string]string{"oldPassword": "wrongpass1", "newPassword": "newpassword1"}, aliceToken)
	if w.Code != http.StatusBadRequest || !strings.Contains(w.Body.String(), "old password is incorrect") {
		t.Fatalf("change wrong old password: status = %d, body = %s", w.Code, w.Body.String())
	}
	// 未登录时修改密码返回 401。
	w = doJSON(t, r, http.MethodPut, "/api/user/password",
		map[string]string{"oldPassword": "password1", "newPassword": "newpassword1"}, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("change without token: status = %d", w.Code)
	}

	// 修改成功：返回新令牌；旧令牌立即失效；新旧密码登录结果对调。
	w = doJSON(t, r, http.MethodPut, "/api/user/password",
		map[string]string{"oldPassword": "password1", "newPassword": "newpassword1"}, aliceToken)
	if w.Code != http.StatusOK {
		t.Fatalf("change: status = %d, body = %s", w.Code, w.Body.String())
	}
	newToken, _ := decodeSession(t, w)

	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, aliceToken)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("old token after change: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, newToken)
	if w.Code != http.StatusOK {
		t.Fatalf("new token after change: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "alice", "password": "password1"}, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("login with old password: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "alice-new", "password": "newpassword1"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("login with new password: status = %d", w.Code)
	}

	// 初始管理员不受其他用户改密影响，仍可登录。
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin", "password": "rootpass123"}, "")
	if w.Code != http.StatusOK {
		t.Fatalf("admin login after user change: status = %d", w.Code)
	}

	// —— 令牌刷新与轮换 ——
	adminToken = decodeAccessToken(t, w)
	w = doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin", "password": "rootpass123"}, "")
	refreshToken := decodeRefreshToken(t, w)

	// 无令牌的刷新请求返回 401。
	w = doJSON(t, r, http.MethodPost, "/api/user/refresh", nil, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("refresh without token: status = %d", w.Code)
	}
	// refresh 令牌换取新会话。
	req := httptest.NewRequest(http.MethodPost, "/api/user/refresh", nil)
	req.Header.Set("Authorization", "Bearer "+refreshToken)
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("refresh: status = %d, body = %s", w.Code, w.Body.String())
	}
	newAccessToken := decodeAccessToken(t, w)
	newRefreshToken := decodeRefreshToken(t, w)
	if newAccessToken == adminToken || newRefreshToken == refreshToken {
		t.Fatalf("refresh should rotate tokens")
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, newAccessToken)
	if w.Code != http.StatusOK {
		t.Fatalf("me with refreshed token: status = %d", w.Code)
	}

	// refresh 令牌不能当作 access 令牌使用；无效 refresh 令牌返回 401。
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, refreshToken)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("refresh token as access: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/user/refresh", nil, "not.a.token")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("refresh with garbage: status = %d", w.Code)
	}

	// access 令牌生成超过 1 小时后，响应头携带新的 access + refresh 令牌。
	db, err := getDB()
	if err != nil {
		t.Fatalf("get db: %v", err)
	}
	var u User
	if err := db.First(&u, 1).Error; err != nil {
		t.Fatalf("load user: %v", err)
	}
	stale := makeTokenWithIat(&u, loadSession(t, db, 1), time.Now().Add(-2*time.Hour))
	req = httptest.NewRequest(http.MethodGet, "/api/user/me", nil)
	req.Header.Set("Authorization", "Bearer "+stale)
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("stale token request: status = %d, body = %s", w.Code, w.Body.String())
	}
	rotated := w.Header().Get("X-Access-Token")
	rotatedRefresh := w.Header().Get("X-Refresh-Token")
	if rotated == "" || rotatedRefresh == "" {
		t.Fatalf("stale token response should rotate both tokens: %v", w.Header())
	}
	// 轮换后旧 refresh 令牌随序列号提升而失效，只有新 refresh 令牌可用。
	w = doJSON(t, r, http.MethodPost, "/api/user/refresh", nil, rotatedRefresh)
	if w.Code != http.StatusOK {
		t.Fatalf("rotated refresh token: status = %d", w.Code)
	}
	// 被轮换掉的旧 refresh 令牌（宽限期内）仍可用于刷新。
	w = doJSON(t, r, http.MethodPost, "/api/user/refresh", nil, refreshToken)
	if w.Code != http.StatusOK {
		t.Fatalf("revoked refresh token in grace: status = %d", w.Code)
	}
	// 轮换后旧令牌在宽限期内仍放行一次（并发竞态兜底），之后失效。
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, stale)
	if w.Code != http.StatusOK {
		t.Fatalf("old token within grace: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, rotated)
	if w.Code != http.StatusOK {
		t.Fatalf("rotated token after activation: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 并发携带同一旧令牌时，序列号只提升一次，仅一个响应下发新令牌。
	var u2 User
	if err := db.First(&u2, 1).Error; err != nil {
		t.Fatalf("load user: %v", err)
	}
	stale2 := makeTokenWithIat(&u2, loadSession(t, db, 1), time.Now().Add(-2*time.Hour))
	const concurrent = 8
	results := make(chan string, concurrent)
	var wg sync.WaitGroup
	for i := 0; i < concurrent; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodGet, "/api/user/me", nil)
			req.Header.Set("Authorization", "Bearer "+stale2)
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)
			results <- rec.Header().Get("X-Access-Token")
		}()
	}
	wg.Wait()
	close(results)
	rotatedCount := 0
	for tok := range results {
		if tok != "" {
			rotatedCount++
		}
	}
	if rotatedCount != 1 {
		t.Fatalf("concurrent stale tokens should rotate exactly once, got %d", rotatedCount)
	}

	// —— 登录设备管理：查看设备列表并踢下线。 ——
	w = doJSON(t, r, http.MethodGet, "/api/user/sessions", nil, "")
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("list sessions without token: status = %d", w.Code)
	}
	// 两台设备登录后，会话列表按最近活跃倒序，当前设备被标记。
	revokedToken, _ := loginAsDevice(t, r, "device-mgmt-a", "rootadmin", "rootpass123")
	deviceToken := decodeAccessToken(t, doJSON(t, r, http.MethodPost, "/api/user/login",
		map[string]string{"account": "rootadmin", "password": "rootpass123"}, ""))
	var sessionsResp struct {
		Data []struct {
			ID        uint   `json:"id"`
			Current   bool   `json:"current"`
			UserAgent string `json:"userAgent"`
		} `json:"data"`
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/sessions", nil, deviceToken)
	if w.Code != http.StatusOK {
		t.Fatalf("list sessions: status = %d, body = %s", w.Code, w.Body.String())
	}
	if err := json.Unmarshal(w.Body.Bytes(), &sessionsResp); err != nil {
		t.Fatalf("decode sessions: %v", err)
	}
	if len(sessionsResp.Data) == 0 {
		t.Fatalf("sessions list should not be empty")
	}
	if !sessionsResp.Data[0].Current {
		t.Fatalf("most recent session should be marked current: %+v", sessionsResp.Data[0])
	}
	// 踢下线 device-mgmt-a 的会话，该设备令牌立即失效。
	var revokedIdx = -1
	for i, s := range sessionsResp.Data {
		if s.UserAgent == "device-mgmt-a" {
			revokedIdx = i
			break
		}
	}
	if revokedIdx == -1 {
		t.Fatalf("device-mgmt-a session should be listed: %+v", sessionsResp.Data)
	}
	w = doJSON(t, r, http.MethodDelete, "/api/user/sessions/"+strconv.FormatUint(uint64(sessionsResp.Data[revokedIdx].ID), 10), nil, deviceToken)
	if w.Code != http.StatusOK {
		t.Fatalf("revoke session: status = %d, body = %s", w.Code, w.Body.String())
	}
	// 不存在或他人的会话返回 404。
	w = doJSON(t, r, http.MethodDelete, "/api/user/sessions/99999", nil, deviceToken)
	if w.Code != http.StatusNotFound {
		t.Fatalf("revoke missing session: status = %d", w.Code)
	}
	// 被吊销设备的 access 令牌不再可用；当前设备不受影响。
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, revokedToken)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("revoked device token: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, deviceToken)
	if w.Code != http.StatusOK {
		t.Fatalf("current device unaffected: status = %d", w.Code)
	}

	// —— 多设备登录：每次登录生成独立的会话记录（IP、UA、时间），
	//    各设备令牌独立刷新与吊销，互不覆盖。 ——
	sessionsBefore := countSessions(t, db, 1)
	devA, refreshA := loginAsDevice(t, r, "device-a", "rootadmin", "rootpass123")
	devB, refreshB := loginAsDevice(t, r, "device-b", "rootadmin", "rootpass123")
	if devA == devB || refreshA == refreshB {
		t.Fatalf("two devices should not share tokens")
	}
	if n := countSessions(t, db, 1); n != sessionsBefore+2 {
		t.Fatalf("each login should record a session: %d", n)
	}
	var devSessions []UserSession
	if err := db.Where("user_id = 1").Order("id DESC").Limit(2).
		Find(&devSessions).Error; err != nil {
		t.Fatalf("load device sessions: %v", err)
	}
	latest := devSessions[0]
	if latest.UserAgent != "device-b" || latest.IP == "" || latest.LoginAt.IsZero() {
		t.Fatalf("session should record UA, IP and login time: %+v", latest)
	}

	// 设备 B 刷新令牌不影响设备 A：两台设备的 access 令牌均可访问。
	req = httptest.NewRequest(http.MethodPost, "/api/user/refresh", nil)
	req.Header.Set("Authorization", "Bearer "+refreshB)
	w = httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("device B refresh: status = %d, body = %s", w.Code, w.Body.String())
	}
	for _, token := range []string{devA, devB} {
		w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, token)
		if w.Code != http.StatusOK {
			t.Fatalf("me with device token: status = %d, body = %s", w.Code, w.Body.String())
		}
	}

	// 吊销设备 A 会话（删除会话记录）后，仅设备 A 失效，设备 B 不受影响。
	if err := db.Where("session_id = ?", decodeSessionID(devA)).
		Delete(&UserSession{}).Error; err != nil {
		t.Fatalf("revoke device A session: %v", err)
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, devA)
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("revoked device A: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodGet, "/api/user/me", nil, devB)
	if w.Code != http.StatusOK {
		t.Fatalf("device B unaffected by A revocation: status = %d", w.Code)
	}
}

// countSessions 统计用户的登录会话记录数。
func countSessions(t *testing.T, db *gorm.DB, userID uint) int {
	t.Helper()
	var n int64
	if err := db.Model(&UserSession{}).Where("user_id = ?", userID).Count(&n).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	return int(n)
}

// loadSession 加载用户的最新一条登录会话记录。
func loadSession(t *testing.T, db *gorm.DB, userID uint) *UserSession {
	t.Helper()
	var s UserSession
	if err := db.Where("user_id = ?", userID).Order("id DESC").First(&s).Error; err != nil {
		t.Fatalf("load user session: %v", err)
	}
	return &s
}

// loginAsDevice 以指定 UA 登录，返回 access 与 refresh 令牌，用于模拟多设备。
func loginAsDevice(t *testing.T, r *gin.Engine, userAgent, account, password string) (string, string) {
	t.Helper()
	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(map[string]string{"account": account, "password": password}); err != nil {
		t.Fatalf("encode login body: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/user/login", &buf)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", userAgent)
	req.RemoteAddr = "10.0.0.1:1234"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("login (%s): status = %d, body = %s", userAgent, w.Code, w.Body.String())
	}
	return decodeAccessToken(t, w), decodeRefreshToken(t, w)
}

// decodeSessionID 从 access 令牌载荷中解析 SessionID。
func decodeSessionID(token string) string {
	body, _, _ := strings.Cut(token, ".")
	payload, _ := base64.RawURLEncoding.DecodeString(body)
	var claims tokenClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		panic(err)
	}
	return claims.SessionID
}

// makeTokenWithIat 按指定签发时间构造绑定给定会话的 access 令牌，用于验证令牌轮换。
func makeTokenWithIat(u *User, s *UserSession, issuedAt time.Time) string {
	claims := tokenClaims{
		UserID:            u.ID,
		Username:          u.Username,
		Type:              tokenTypeAccess,
		IssuedAt:          issuedAt.Unix(),
		Serial:            s.Serial,
		SessionID:         s.SessionID,
		ExpiresAt:         time.Now().Add(accessTokenTTL).Unix(),
		PasswordChangedAt: u.PasswordChangedAt.Unix(),
	}
	payload, err := json.Marshal(claims)
	if err != nil {
		panic(err)
	}
	body := base64.RawURLEncoding.EncodeToString(payload)
	return body + "." + sign(body)
}

// decodeAccessToken 解码会话响应中的 accessToken。
func decodeAccessToken(t *testing.T, w *httptest.ResponseRecorder) string {
	t.Helper()
	token, _ := decodeSession(t, w)
	return token
}
