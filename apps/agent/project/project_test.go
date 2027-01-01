package project

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"

	"ai-notes/space"
)

// setupRouter 用临时 SQLite 文件初始化 space 与 project 路由，
// 项目依赖 space 接口选择当前工作区。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "project.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	space.Handler(r.Group("/api/space"))
	Handler(r.Group("/api/agent/projects"))
	return r
}

func doJSON(t *testing.T, r *gin.Engine, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	return doJSONUser(t, r, method, path, body, "")
}

// doJSONUser 允许指定 X-User-ID 以模拟不同用户。
func doJSONUser(t *testing.T, r *gin.Engine, method, path string, body any, userID string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if userID != "" {
		req.Header.Set("X-User-ID", userID)
	}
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

func TestProjectCRUD(t *testing.T) {
	r := setupRouter(t)

	// 未选择工作区时列表仅含内置系统项目
	w := doJSON(t, r, http.MethodGet, "/api/agent/projects", nil)
	_ = w
	if w.Code != http.StatusOK {
		t.Fatalf("list without space: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 未选择工作区时创建被拒绝
	w = doJSON(t, r, http.MethodPost, "/api/agent/projects", map[string]string{"name": "x"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("create without space: status = %d", w.Code)
	}

	// 校验：空名称 → 400
	w = doJSON(t, r, http.MethodPost, "/api/agent/projects", map[string]string{"name": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank name: status = %d", w.Code)
	}

	// 选择工作区后再操作
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create space: status = %d", w.Code)
	}
	spaceID := uint(decodeData(t, w)["id"].(float64))
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": spaceID})
	if w.Code != http.StatusOK {
		t.Fatalf("select space: status = %d", w.Code)
	}

	// 创建项目：name/path（id 从 100 开始）
	w = doJSON(t, r, http.MethodPost, "/api/agent/projects", map[string]string{
		"name": "demo",
		"path": "/home/demo",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["name"] != "demo" || created["path"] != "/home/demo" {
		t.Fatalf("create: unexpected data %v", created)
	}
	projectID := uint(created["id"].(float64))
	_ = projectID
	if projectID < reservedIDLimit {
		t.Fatalf("create: expected id >= %d, got %v", reservedIDLimit, created["id"])
	}

	// 校验：空名称 → 400
	w = doJSON(t, r, http.MethodPost, "/api/agent/projects", map[string]string{"name": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank name: status = %d", w.Code)
	}

	// 创建第二个项目后列表返回系统预留项目 + 用户项目
	w = doJSON(t, r, http.MethodPost, "/api/agent/projects", map[string]string{
		"name": "second",
		"path": "/home/second",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/agent/projects", nil)
	var list struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 3 {
		t.Fatalf("list: expected 3 projects (system + demo + second), got %d", len(list.Data))
	}

	// 部分更新：仅改 path
	w = doJSON(t, r, http.MethodPut, fmt.Sprintf("/api/agent/projects/%d", projectID), map[string]string{"path": "/opt/demo"})
	if w.Code != http.StatusOK {
		t.Fatalf("update: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated := decodeData(t, w)
	if updated["name"] != "demo" || updated["path"] != "/opt/demo" {
		t.Fatalf("update: partial update broken, got %v", updated)
	}
	// 空名称 → 400
	w = doJSON(t, r, http.MethodPut, fmt.Sprintf("/api/agent/projects/%d", projectID), map[string]string{"name": "  "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update blank name: status = %d", w.Code)
	}
	// 不存在的项目 → 404
	w = doJSON(t, r, http.MethodPut, "/api/agent/projects/999", map[string]string{"name": "x"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("update missing: status = %d", w.Code)
	}

	// 用户隔离：其他用户看不到用户项目（但内置系统项目仍可见）
	w = doJSONUser(t, r, http.MethodGet, "/api/agent/projects", nil, "other")
	var otherList struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &otherList); err != nil {
		t.Fatalf("decode other list: %v", err)
	}
	if len(otherList.Data) != 1 {
		t.Fatalf("other user list: expected 1 project, got %d", len(otherList.Data))
	}
	w = doJSONUser(t, r, http.MethodPut, fmt.Sprintf("/api/agent/projects/%d", projectID), map[string]string{"name": "x"}, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user update: status = %d", w.Code)
	}
	w = doJSONUser(t, r, http.MethodDelete, fmt.Sprintf("/api/agent/projects/%d", projectID), nil, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user delete: status = %d", w.Code)
	}

	// 系统预留项目内置返回（id < 100）且不可删除
	w = doJSON(t, r, http.MethodDelete, "/api/agent/projects/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("delete system project: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 用户项目可删除
	w = doJSON(t, r, http.MethodDelete, fmt.Sprintf("/api/agent/projects/%d", projectID), nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, fmt.Sprintf("/api/agent/projects/%d", projectID), nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/agent/projects", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 2 {
		t.Fatalf("list after delete: expected 2 projects, got %d", len(list.Data))
	}
}
