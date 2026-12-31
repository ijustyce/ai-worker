package space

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
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "space.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Handler(r.Group("/api/space"))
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

func decodeData(t *testing.T, w *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var resp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response %q: %v", w.Body.String(), err)
	}
	data, _ := resp["data"].(map[string]any)
	return data
}

func TestWorkspaceCRUD(t *testing.T) {
	r := setupRouter(t)

	// 初始为空列表
	w := doJSON(t, r, http.MethodGet, "/api/space/workspaces", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("list: status = %d, body = %s", w.Code, w.Body.String())
	}
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list: expected empty data, got %s", w.Body.String())
	}

	// 创建
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["name"] != "alpha" {
		t.Fatalf("create: unexpected data %v", created)
	}
	id := uint(created["id"].(float64))

	// 重名冲突
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	if w.Code != http.StatusConflict {
		t.Fatalf("duplicate: status = %d", w.Code)
	}
	// 空名称
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank name: status = %d", w.Code)
	}

	// 未选择时 current 为 null
	w = doJSON(t, r, http.MethodGet, "/api/space/current", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":null`)) {
		t.Fatalf("current: expected null, got %s", w.Body.String())
	}

	// 选择并记住
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": id})
	if w.Code != http.StatusOK {
		t.Fatalf("select: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/space/current", nil)
	if !bytes.Contains(w.Body.Bytes(), []byte(`"name":"alpha"`)) {
		t.Fatalf("current: expected alpha, got %s", w.Body.String())
	}

	// 选择不存在的工作区
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": 404})
	if w.Code != http.StatusNotFound {
		t.Fatalf("select missing: status = %d", w.Code)
	}

	// 重命名
	w = doJSON(t, r, http.MethodPut, "/api/space/workspaces/1", map[string]string{"name": "beta"})
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"name":"beta"`)) {
		t.Fatalf("update: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 删除后 current 回退为 null，重复删除 404
	w = doJSON(t, r, http.MethodDelete, "/api/space/workspaces/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/space/current", nil)
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":null`)) {
		t.Fatalf("current after delete: expected null, got %s", w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, "/api/space/workspaces/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}

	// 排序：新建两个工作区后按给定顺序重排
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "gamma"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create gamma: status = %d", w.Code)
	}
	gammaID := uint(decodeData(t, w)["id"].(float64))
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "delta"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create delta: status = %d", w.Code)
	}
	deltaID := uint(decodeData(t, w)["id"].(float64))
	// 创建的工作区默认按 id 升序：gamma、delta
	w = doJSON(t, r, http.MethodPut, "/api/space/workspaces/order", map[string][]uint{
		"ids": {deltaID, gammaID},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("reorder: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodGet, "/api/space/workspaces", nil)
	var list struct {
		Data []struct {
			Name string `json:"name"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 2 || list.Data[0].Name != "delta" || list.Data[1].Name != "gamma" {
		t.Fatalf("reorder: expected [delta gamma], got %+v", list.Data)
	}

	// 排序请求覆盖不全 → 400
	w = doJSON(t, r, http.MethodPut, "/api/space/workspaces/order", map[string][]uint{"ids": {gammaID}})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("reorder partial: status = %d", w.Code)
	}
}
