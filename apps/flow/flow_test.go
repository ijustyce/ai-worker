package flow

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// setupRouter 用临时 SQLite 文件初始化 flow 路由。dbOnce 是包级 sync.Once，
// 所有断言集中在一个测试函数内完成。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "flow.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Handler(r.Group("/api/flow"))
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

func decodeList(t *testing.T, w *httptest.ResponseRecorder) []map[string]any {
	t.Helper()
	var resp struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode list %q: %v", w.Body.String(), err)
	}
	return resp.Data
}

func TestFlowCRUD(t *testing.T) {
	r := setupRouter(t)

	// 初始列表为空
	w := doJSON(t, r, http.MethodGet, "/api/flow/flows", nil)
	if w.Code != http.StatusOK || !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("list initial: status = %d, body = %s", w.Code, w.Body.String())
	}

	// 校验：空名称 / 空白名称 → 400
	w = doJSON(t, r, http.MethodPost, "/api/flow/flows", map[string]any{"name": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("blank name: status = %d", w.Code)
	}

	// 创建（仅名称）：graph 缺省为空画布，时间为 UTC
	w = doJSON(t, r, http.MethodPost, "/api/flow/flows", map[string]any{"name": "发布流程"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create: status = %d, body = %s", w.Code, w.Body.String())
	}
	created := decodeData(t, w)
	if created["name"] != "发布流程" {
		t.Fatalf("create: unexpected name %v", created["name"])
	}
	graph, _ := created["graph"].(map[string]any)
	if len(graph["nodes"].([]any)) != 0 || len(graph["edges"].([]any)) != 0 {
		t.Fatalf("create: expected empty graph, got %v", created["graph"])
	}
	for _, key := range []string{"createdAt", "updatedAt"} {
		s, _ := created[key].(string)
		if !strings.HasSuffix(s, "Z") {
			t.Fatalf("create: %s = %q is not UTC", key, s)
		}
	}

	// 创建时携带非法 graph → 400
	w = doJSON(t, r, http.MethodPost, "/api/flow/flows", map[string]any{
		"name":  "bad",
		"graph": map[string]any{"nodes": "not-an-array"},
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("create invalid graph: status = %d", w.Code)
	}

	// 第二条后列表返回两条，且按更新时间倒序
	w = doJSON(t, r, http.MethodPost, "/api/flow/flows", map[string]any{"name": "回归流程"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create second: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows", nil)
	list := decodeList(t, w)
	if len(list) != 2 {
		t.Fatalf("list: expected 2 flows, got %d", len(list))
	}
	if list[0]["name"] != "回归流程" {
		t.Fatalf("list: expected newest first, got %v", list[0]["name"])
	}

	// 查询：q 按名称模糊匹配
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows?q=发布", nil)
	list = decodeList(t, w)
	if len(list) != 1 || list[0]["name"] != "发布流程" {
		t.Fatalf("list q=发布: unexpected result %v", list)
	}
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows?q=不存在", nil)
	if len(decodeList(t, w)) != 0 {
		t.Fatalf("list q=不存在: expected empty")
	}

	// 获取单个：正常 / 不存在 / 非法 ID
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows/1", nil)
	if w.Code != http.StatusOK || decodeData(t, w)["name"] != "发布流程" {
		t.Fatalf("get: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows/999", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("get missing: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows/abc", nil)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("get invalid id: status = %d", w.Code)
	}

	// 部分更新：仅改名称，画布保持不变
	w = doJSON(t, r, http.MethodPut, "/api/flow/flows/1", map[string]any{"name": "发布流程 v2"})
	if w.Code != http.StatusOK {
		t.Fatalf("update name: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated := decodeData(t, w)
	if updated["name"] != "发布流程 v2" {
		t.Fatalf("update name: got %v", updated["name"])
	}
	graph, _ = updated["graph"].(map[string]any)
	if len(graph["nodes"].([]any)) != 0 {
		t.Fatalf("update name: graph should stay empty, got %v", updated["graph"])
	}
	// 仅更新画布
	w = doJSON(t, r, http.MethodPut, "/api/flow/flows/1", map[string]any{
		"graph": map[string]any{
			"nodes": []any{map[string]any{"id": "n1"}},
			"edges": []any{},
		},
	})
	if w.Code != http.StatusOK {
		t.Fatalf("update graph: status = %d, body = %s", w.Code, w.Body.String())
	}
	updated = decodeData(t, w)
	graph, _ = updated["graph"].(map[string]any)
	if len(graph["nodes"].([]any)) != 1 || updated["name"] != "发布流程 v2" {
		t.Fatalf("update graph: unexpected data %v", updated)
	}
	// 校验：空名称 / 非法 graph → 400；不存在 → 404
	w = doJSON(t, r, http.MethodPut, "/api/flow/flows/1", map[string]any{"name": " "})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update blank name: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPut, "/api/flow/flows/1", map[string]any{
		"graph": map[string]any{"edges": []any{}},
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("update graph missing nodes: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodPut, "/api/flow/flows/999", map[string]any{"name": "x"})
	if w.Code != http.StatusNotFound {
		t.Fatalf("update missing: status = %d", w.Code)
	}

	// 用户隔离：其他用户看不到、改不了、删不了该流程图
	w = doJSONUser(t, r, http.MethodGet, "/api/flow/flows", nil, "other")
	if !bytes.Contains(w.Body.Bytes(), []byte(`"data":[]`)) {
		t.Fatalf("other user list: expected empty, got %s", w.Body.String())
	}
	w = doJSONUser(t, r, http.MethodPut, "/api/flow/flows/1", map[string]any{"name": "x"}, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user update: status = %d", w.Code)
	}
	w = doJSONUser(t, r, http.MethodDelete, "/api/flow/flows/1", nil, "other")
	if w.Code != http.StatusNotFound {
		t.Fatalf("other user delete: status = %d", w.Code)
	}

	// 删除后列表剩一条，重复删除 404
	w = doJSON(t, r, http.MethodDelete, "/api/flow/flows/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d, body = %s", w.Code, w.Body.String())
	}
	w = doJSON(t, r, http.MethodDelete, "/api/flow/flows/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/flow/flows", nil)
	if len(decodeList(t, w)) != 1 {
		t.Fatalf("list after delete: expected 1 flow")
	}
}
