package note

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

// setupRouter 用临时 SQLite 文件初始化 space 与 note 路由，
// 笔记依赖 space 接口选择当前工作区。dbOnce 是包级 sync.Once，
// 所有断言集中在一个测试函数内完成。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "note.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	space.Handler(r.Group("/api/space"))
	Handler(r.Group("/api/note"))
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

func TestNoteCRUD(t *testing.T) {
	r := setupRouter(t)

	// 未选择工作区时列表为空
	w := doJSON(t, r, http.MethodGet, "/api/note/notes", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list without space: status = %d, body = %s", w.Code, w.Body.String())
	}
	// 未选择工作区时创建被拒绝
	w = doJSON(t, r, http.MethodPost, "/api/note/notes", map[string]string{"title": "x"})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("create without space: status = %d", w.Code)
	}

	// 创建工作区并选中
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	if w.Code != http.StatusOK && w.Code != http.StatusCreated {
		t.Fatalf("create space: status = %d", w.Code)
	}
	spaceID := uint(decodeData(t, w)["id"].(float64))
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": spaceID})
	if w.Code != http.StatusOK {
		t.Fatalf("select space: status = %d", w.Code)
	}

	// 创建：Content 可缺省，初始未收藏
	w = doJSON(t, r, http.MethodPost, "/api/note/notes", map[string]any{
		"title":   "hello notes",
		"content": "# heading",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["title"] != "hello notes" || created["content"] != "# heading" || created["favorite"] != false {
		t.Fatalf("create: unexpected data %v", created)
	}
	if created["favoriteAt"] != nil {
		t.Fatalf("create: favoriteAt should be null, got %v", created["favoriteAt"])
	}
	// 时间字段统一为 UTC（以 Z 结尾）
	for _, key := range []string{"createdAt", "updatedAt"} {
		s, _ := created[key].(string)
		if !strings.HasSuffix(s, "Z") {
			t.Fatalf("create: %s = %q is not UTC", key, s)
		}
	}

	// 校验：空标题 → 400
	w = doJSON(t, r, http.MethodPost, "/api/note/notes", map[string]any{"title": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank title: status = %d", w.Code)
	}

	// 创建第二条后列表返回两条
	w = doJSON(t, r, http.MethodPost, "/api/note/notes", map[string]any{
		"title": "second note",
	})
	if w.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/note/notes", nil)
	var list struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 2 {
		t.Fatalf("list: expected 2 notes, got %d", len(list.Data))
	}

	// 部分更新：仅改 title，content 保持不变
	w = doJSON(t, r, http.MethodPut, "/api/note/notes/1", map[string]any{"title": "renamed"})
	if w.Code != http.StatusOK {
		t.Fatalf("update: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated := decodeData(t, w)
	if updated["title"] != "renamed" || updated["content"] != "# heading" {
		t.Fatalf("update: partial update broken, got %v", updated)
	}
	// 空标题 → 400
	w = doJSON(t, r, http.MethodPut, "/api/note/notes/1", map[string]any{"title": ""})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update blank title: status = %d", w.Code)
	}
	// 收藏：favoriteAt 被写入
	w = doJSON(t, r, http.MethodPut, "/api/note/notes/1", map[string]any{"favorite": true})
	if w.Code != http.StatusOK {
		t.Fatalf("favorite: status = %d", w.Code)
	}
	fav := decodeData(t, w)
	if fav["favorite"] != true || fav["favoriteAt"] == nil {
		t.Fatalf("favorite: unexpected data %v", fav)
	}
	if s, _ := fav["favoriteAt"].(string); !strings.HasSuffix(s, "Z") {
		t.Fatalf("favorite: favoriteAt = %q is not UTC", s)
	}
	// 取消收藏：favoriteAt 清空
	w = doJSON(t, r, http.MethodPut, "/api/note/notes/1", map[string]any{"favorite": false})
	if w.Code != http.StatusOK {
		t.Fatalf("unfavorite: status = %d", w.Code)
	}
	unfav := decodeData(t, w)
	if unfav["favorite"] != false || unfav["favoriteAt"] != nil {
		t.Fatalf("unfavorite: unexpected data %v", unfav)
	}
	// 不存在的笔记 → 404
	w = doJSON(t, r, http.MethodPut, "/api/note/notes/999", map[string]any{"title": "x"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("update missing: status = %d", w.Code)
	}

	// 用户隔离：其他用户看不到、改不了、删不了该笔记
	w = doJSONUser(t, r, http.MethodGet, "/api/note/notes", nil, "other")
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("other user list: expected empty, got %s", w.Body.String())
	}
	w = doJSONUser(t, r, http.MethodPut, "/api/note/notes/1", map[string]any{"title": "x"}, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user update: status = %d", w.Code)
	}
	w = doJSONUser(t, r, http.MethodDelete, "/api/note/notes/1", nil, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user delete: status = %d", w.Code)
	}

	// 删除后列表剩一条，重复删除 404
	w = doJSON(t, r, http.MethodDelete, "/api/note/notes/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, "/api/note/notes/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/note/notes", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 1 {
		t.Fatalf("list after delete: expected 1 note, got %d", len(list.Data))
	}
}
