package task

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"ai-notes/space"
)

// setupRouter 用临时 SQLite 文件初始化 space 与 task 路由，
// 任务依赖 space 接口选择当前工作区。dbOnce 是包级 sync.Once，
// 所有断言集中在一个测试函数内完成。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "task.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	space.Handler(r.Group("/api/space"))
	Handler(r.Group("/api/task"))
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

func TestTaskCRUD(t *testing.T) {
	r := setupRouter(t)

	// 未选择工作区时列表为空
	w := doJSON(t, r, http.MethodGet, "/api/task/tasks", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list without space: status = %d, body = %s", w.Code, w.Body.String())
	}
	// 未选择工作区时创建被拒绝
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{"title": "x"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("create without space: status = %d", w.Code)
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

	// 创建：缺省 status/priority
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{
		"title":   "write docs",
		"dueDate": "2026-12-31T00:00:00Z",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["title"] != "write docs" || created["status"] != "to schedule" || created["priority"] != "low" {
		t.Fatalf("create: unexpected data %v", created)
	}
	// 时间字段统一为 UTC（以 Z 结尾）
	for _, key := range []string{"createdAt", "updatedAt", "dueDate"} {
		s, _ := created[key].(string)
		if !strings.HasSuffix(s, "Z") {
			t.Fatalf("create: %s = %q is not UTC", key, s)
		}
	}

	// 校验：非法 status / 缺少 dueDate / 空标题 → 400
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{
		"title": "x", "status": "bogus", "dueDate": "2026-12-31T00:00:00Z",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid status: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{"title": "x"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("missing dueDate: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{"title": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank title: status = %d", w.Code)
	}

	// 创建第二条（显式 status/priority）后列表返回两条
	w = doJSON(t, r, http.MethodPost, "/api/task/tasks", map[string]any{
		"title": "review pr", "status": "in progress", "priority": "critical",
		"dueDate": "2027-01-15T08:00:00Z",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/task/tasks", nil)
	var list struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 2 {
		t.Fatalf("list: expected 2 tasks, got %d", len(list.Data))
	}

	// 部分更新：仅改 status
	w = doJSON(t, r, http.MethodPut, "/api/task/tasks/1", map[string]any{"status": "done"})
	if w.Code != http.StatusOK {
		t.Fatalf("update: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated := decodeData(t, w)
	if updated["status"] != "done" || updated["title"] != "write docs" || updated["priority"] != "low" {
		t.Fatalf("update: partial update broken, got %v", updated)
	}
	// 非法 priority → 400
	w = doJSON(t, r, http.MethodPut, "/api/task/tasks/1", map[string]any{"priority": "bogus"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update invalid priority: status = %d", w.Code)
	}
	// 不存在的任务 → 404
	w = doJSON(t, r, http.MethodPut, "/api/task/tasks/999", map[string]any{"status": "done"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("update missing: status = %d", w.Code)
	}

	// 用户隔离：其他用户看不到、改不了、删不了该任务
	w = doJSONUser(t, r, http.MethodGet, "/api/task/tasks", nil, "other")
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("other user list: expected empty, got %s", w.Body.String())
	}
	w = doJSONUser(t, r, http.MethodPut, "/api/task/tasks/1", map[string]any{"status": "done"}, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user update: status = %d", w.Code)
	}
	w = doJSONUser(t, r, http.MethodDelete, "/api/task/tasks/1", nil, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user delete: status = %d", w.Code)
	}

	// 删除后列表剩一条，重复删除 404
	w = doJSON(t, r, http.MethodDelete, "/api/task/tasks/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, "/api/task/tasks/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/task/tasks", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 1 {
		t.Fatalf("list after delete: expected 1 task, got %d", len(list.Data))
	}
}
