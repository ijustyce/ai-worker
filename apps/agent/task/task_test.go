package task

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

// setupRouter 用临时 SQLite 文件初始化 space 与 task 路由，
// 任务依赖 space 接口选择当前工作区。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "task.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	space.Handler(r.Group("/api/space"))
	Handler(r.Group("/api/agent/tasks"))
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
	w := doJSON(t, r, http.MethodGet, "/api/agent/tasks", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list without space: status = %d, body = %s", w.Code, w.Body.String())
	}
	// 未选择工作区时创建被拒绝
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{"title": "x"})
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

	// 创建：缺省 status 为 "to do"
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{
		"projectId":   1,
		"title":       "write docs",
		"description": "multi line body",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["status"] != "to do" || created["title"] != "write docs" ||
		created["description"] != "multi line body" {
		t.Fatalf("create: unexpected data %v", created)
	}

	// 校验：非法 status → 400
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{
		"title":  "x",
		"status": "bogus",
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid status: status = %d", w.Code)
	}

	// 创建第二条（显式 status）后列表返回两条
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{"title": "review pr", "status": "in progress"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/agent/tasks", nil)
	var list struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 2 {
		t.Fatalf("list: expected 2 tasks, got %d", len(list.Data))
	}

	// 部分更新：改 status 与 description，未出现的字段保持不变
	w = doJSON(t, r, http.MethodPut, "/api/agent/tasks/1", map[string]any{"status": "done", "description": "updated body"})
	if w.Code != http.StatusOK {
		t.Fatalf("update: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated := decodeData(t, w)
	if updated["status"] != "done" || updated["title"] != "write docs" ||
		updated["description"] != "updated body" {
		t.Fatalf("update: partial update broken, got %v", updated)
	}
	// 非法 status → 400
	w = doJSON(t, r, http.MethodPut, "/api/agent/tasks/1", map[string]any{"status": "bogus"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update invalid status: status = %d", w.Code)
	}
	// 不存在的任务 → 404
	w = doJSON(t, r, http.MethodPut, "/api/agent/tasks/999", map[string]any{"status": "done"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("update missing: status = %d", w.Code)
	}

	// 用户隔离：其他用户看不到、改不了、删不了该任务
	w = doJSONUser(t, r, http.MethodGet, "/api/agent/tasks", nil, "other")
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("other user list: expected empty, got %s", w.Body.String())
	}
	w = doJSONUser(t, r, http.MethodPut, "/api/agent/tasks/1", map[string]any{"status": "done"}, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user update: status = %d", w.Code)
	}
	w = doJSONUser(t, r, http.MethodDelete, "/api/agent/tasks/1", nil, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user delete: status = %d", w.Code)
	}

	// 删除后列表剩一条，重复删除 404
	w = doJSON(t, r, http.MethodDelete, "/api/agent/tasks/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, "/api/agent/tasks/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/agent/tasks", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 1 {
		t.Fatalf("list after delete: expected 1 task, got %d", len(list.Data))
	}

	// 上移/下移排序（新建工作区与三条任务；dbOnce 在测试间共享，工作区名需唯一）
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "move-ws"})
	moveSpaceID := uint(decodeData(t, w)["id"].(float64))
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": moveSpaceID})
	if w.Code != http.StatusOK {
		t.Fatalf("select move space: status = %d", w.Code)
	}
	for i := 1; i <= 3; i++ {
		w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{
			"title": fmt.Sprintf("task %d", i),
		})
		if w.Code != http.StatusCreated {
			t.Fatalf("create task %d: status = %d", i, w.Code)
		}
	}

	listIDs := func() []float64 {
		w := doJSON(t, r, http.MethodGet, "/api/agent/tasks", nil)
		if w.Code != http.StatusOK {
			t.Fatalf("list: status = %d, body = %s", w.Code, w.Body.String())
		}
		var resp struct {
			Data []map[string]any `json:"data"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
			t.Fatalf("decode list: %v", err)
		}
		ids := make([]float64, 0, len(resp.Data))
		for _, item := range resp.Data {
			ids = append(ids, item["id"].(float64))
		}
		return ids
	}

	// 初始顺序：按创建顺序
	initial := listIDs()
	if len(initial) != 3 {
		t.Fatalf("initial order: %v", initial)
	}

	// 非法 direction → 400
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks/2/move", map[string]any{"direction": "left"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("invalid direction: status = %d", w.Code)
	}

	// 末条上移 → 与倒数第二条交换
	w = doJSON(t, r, http.MethodPost, fmt.Sprintf("/api/agent/tasks/%v/move", uint(initial[2])), map[string]any{"direction": "up"})
	if w.Code != http.StatusOK {
		t.Fatalf("move up: status = %d, body = %s", w.Code, w.Body.String())
	}
	if got := listIDs(); got[0] != initial[0] || got[1] != initial[2] || got[2] != initial[1] {
		t.Fatalf("after move up: %v", got)
	}

	// 首条上移（已在首位，不改动）
	w = doJSON(t, r, http.MethodPost, fmt.Sprintf("/api/agent/tasks/%v/move", uint(initial[0])), map[string]any{"direction": "up"})
	if w.Code != http.StatusOK {
		t.Fatalf("move up first: status = %d", w.Code)
	}
	if got := listIDs(); got[0] != initial[0] || got[1] != initial[2] || got[2] != initial[1] {
		t.Fatalf("move up first unchanged: %v", got)
	}

	// 当前末条下移（已在末位，不改动）
	last := listIDs()[2]
	w = doJSON(t, r, http.MethodPost, fmt.Sprintf("/api/agent/tasks/%v/move", uint(last)), map[string]any{"direction": "down"})
	if w.Code != http.StatusOK {
		t.Fatalf("move down last: status = %d", w.Code)
	}
	if got := listIDs(); got[0] != initial[0] || got[1] != initial[2] || got[2] != initial[1] {
		t.Fatalf("move down last unchanged: %v", got)
	}

	// 中间一条上移，回到初始顺序
	w = doJSON(t, r, http.MethodPost, fmt.Sprintf("/api/agent/tasks/%v/move", uint(initial[1])), map[string]any{"direction": "up"})
	if w.Code != http.StatusOK {
		t.Fatalf("move back: status = %d", w.Code)
	}
	if got := listIDs(); got[0] != initial[0] || got[1] != initial[1] || got[2] != initial[2] {
		t.Fatalf("after move back: %v", got)
	}

	// 不存在的任务 → 404
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks/999999/move", map[string]any{"direction": "up"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("move missing: status = %d", w.Code)
	}

	// 新建的任务应排在列表末尾（即使已有任务的排序值从 0 开始）
	w = doJSON(t, r, http.MethodPost, "/api/agent/tasks", map[string]any{"title": "newest"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create newest: status = %d, body = %s", w.Code, w.Body.String())
	}
	newID := decodeData(t, w)["id"].(float64)
	if got := listIDs(); got[len(got)-1] != newID {
		t.Fatalf("new task should be appended: %v", got)
	}
}
