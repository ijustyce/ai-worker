package system

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"
)

// setupRouter 用临时 SQLite 文件初始化路由。
// dbOnce 是包级 sync.Once，所有断言集中在一个测试函数内完成。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "system.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Handler(r.Group("/api/system"))
	return r
}

func doJSON(t *testing.T, r *gin.Engine, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func doJSONWithUser(t *testing.T, r *gin.Engine, method, path, userID string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-User-ID", userID)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func decodeData(t *testing.T, w *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var resp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response %q: %v", w.Body.String(), err)
	}
	data, _ := resp["data"].(map[string]any)
	return data
}

func TestSystemSettings(t *testing.T) {
	r := setupRouter(t)

	// 初始为空列表
	w := doJSON(t, r, http.MethodGet, "/api/system/settings", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("list: status = %d, body = %s", w.Code, w.Body.String())
	}
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list: expected empty data, got %s", w.Body.String())
	}

	// 读取未设置的 key → data 为 null
	w = doJSON(t, r, http.MethodGet, "/api/system/settings/theme", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":null`)) {
		t.Fatalf("get missing: expected null, got %s", w.Body.String())
	}

	// 写入并回读
	w = doJSON(t, r, http.MethodPut, "/api/system/settings/theme", map[string]string{"value": "dark"})
	if w.Code != http.StatusOK {
		t.Fatalf("set: status = %d, body = %s", w.Code, w.Body.String())
	}
	if decodeData(t, w)["value"] != "dark" {
		t.Fatalf("set: unexpected data %v", decodeData(t, w))
	}
	id := decodeData(t, w)["id"].(float64)

	w = doJSON(t, r, http.MethodGet, "/api/system/settings/theme", nil)
	if !bytes.Contains(w.Body.Bytes(), []byte(`"value":"dark"`)) {
		t.Fatalf("get: expected dark, got %s", w.Body.String())
	}

	// 覆盖更新：值变化、id 不变
	w = doJSON(t, r, http.MethodPut, "/api/system/settings/theme", map[string]string{"value": "light"})
	if w.Code != http.StatusOK || decodeData(t, w)["value"] != "light" {
		t.Fatalf("overwrite: status = %d, body = %s", w.Code, w.Body.String())
	}
	if decodeData(t, w)["id"].(float64) != id {
		t.Fatalf("overwrite: id changed, body = %s", w.Body.String())
	}

	// 列表包含刚写入的配置
	w = doJSON(t, r, http.MethodGet, "/api/system/settings", nil)
	if !bytes.Contains(w.Body.Bytes(), []byte(`"key":"theme"`)) {
		t.Fatalf("list: expected theme, got %s", w.Body.String())
	}

	// 用户隔离：其他用户读不到 default 用户写入的值
	w = doJSONWithUser(t, r, http.MethodGet, "/api/system/settings/theme", "alice", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":null`)) {
		t.Fatalf("isolation: expected null for other user, got %s", w.Body.String())
	}

	// 非法请求体 → 400
	w = doJSON(t, r, http.MethodPut, "/api/system/settings/theme", map[string]int{"value": 1})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("bad body: status = %d", w.Code)
	}
}
