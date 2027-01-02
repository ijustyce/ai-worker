package worker

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"ai-notes/agent/task"
)

// setup 初始化临时 SQLite 数据库、附件目录与假 OpenCode 服务器，
// 返回 gin 路由与假服务器关闭函数。
func setup(t *testing.T) (*gin.Engine, *httptest.Server) {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "worker.db"))
	t.Setenv("GORM_LOG_LEVEL", "silent")
	t.Setenv(EnvOpenCodeAddr, "") // 默认未设置，由测试按需覆盖
	// task 包与 worker 包共享同一个 agent_tasks 表；task 包内部有独立
	// dbOnce，无法跨包重置，因此测试中直接通过数据库操作任务。
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Handler(r.Group("/api/agent/worker"))
	return r, nil
}

// fakeOpenCode 模拟 OpenCode 服务端：支持创建/删除会话、接收 prompt、
// 查询消息。返回地址与收到的 prompt 记录。
func fakeOpenCode(t *testing.T) (string, *sessionRecorder) {
	t.Helper()
	rec := &sessionRecorder{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/api/session":
			rec.mu.Lock()
			rec.sessionCount++
			id := rec.sessionCount
			rec.mu.Unlock()
			writeJSON(w, map[string]any{"data": map[string]any{"id": fmt.Sprintf("ses%d", id)}})
		case r.Method == http.MethodDelete:
			w.WriteHeader(http.StatusOK)
		case r.Method == http.MethodPost && strings.Contains(r.URL.Path, "/prompt"):
			var body promptBody
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Errorf("decode prompt: %v", err)
			}
			rec.mu.Lock()
			rec.prompts = append(rec.prompts, body)
			rec.completed = true
			rec.mu.Unlock()
			w.WriteHeader(http.StatusOK)
		case r.Method == http.MethodGet:
			rec.mu.Lock()
			messages := []map[string]any{}
			if rec.completed {
				messages = append(messages, map[string]any{
					"type":   "assistant",
					"time":   map[string]any{"created": 1, "completed": 2},
					"tokens": map[string]any{"input": 10, "output": 5, "reasoning": 2},
					"cost":   0.01,
				})
			}
			rec.mu.Unlock()
			writeJSON(w, messages)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(srv.Close)
	return srv.URL, rec
}

type sessionRecorder struct {
	mu          sync.Mutex
	sessionCount int
	prompts     []promptBody
	completed   bool
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(v); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
	}
}

// insertTask 直接向 agent_tasks 表插入一条待办任务。
func insertTask(t *testing.T, userID, title string, projectID uint) {
	t.Helper()
	db, err := getDB()
	if err != nil {
		t.Fatalf("getDB: %v", err)
	}
	task := task.Task{UserID: userID, Title: title, Status: "to do", ProjectID: projectID}
	if err := db.Create(&task).Error; err != nil {
		t.Fatalf("insert task: %v", err)
	}
}

func TestStartWithoutAddr(t *testing.T) {
	setup(t)
	if err := Start(); err == nil {
		t.Fatal("expected error when OPENCODE_ADDR is unset")
	}
}

func TestWorkerProcessesTasks(t *testing.T) {
	addr, rec := fakeOpenCode(t)
	setup(t)
	t.Setenv(EnvOpenCodeAddr, addr)
	insertTask(t, "u1", "write docs", 1)

	if err := Start(); err != nil {
		t.Fatalf("start: %v", err)
	}
	defer func() { _ = Stop(false) }()

	// 等待任务被处理为 done（轮询间隔 3s，留出余量）。
	db, err := getDB()
	if err != nil {
		t.Fatalf("getDB: %v", err)
	}
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		var n int64
		db.Model(task.Task{}).Where("status = ?", "done").Count(&n)
		if n == 1 {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}

	var done task.Task
	db.Where("status = ?", "done").First(&done)
	if done.Title != "write docs" {
		t.Fatalf("task not done: %+v", done)
	}
	if done.Tokens != 17 || done.Cost != 0.01 {
		t.Fatalf("stats not written: tokens=%d cost=%v", done.Tokens, done.Cost)
	}
	if done.BeginAt == nil || done.CompletedAt == nil {
		t.Fatalf("timestamps not written: %+v", done)
	}
	if done.Takes <= 0 || done.Speed <= 0 {
		t.Fatalf("takes/speed not written: %+v", done)
	}

	rec.mu.Lock()
	gotPrompts := len(rec.prompts)
	rec.mu.Unlock()
	if gotPrompts != 1 {
		t.Fatalf("expected 1 prompt, got %d", gotPrompts)
	}
}

func TestStopTwice(t *testing.T) {
	setup(t)
	if err := Stop(false); err == nil {
		t.Fatal("expected error stopping non-running worker")
	}
}

func TestStartTwice(t *testing.T) {
	addr, _ := fakeOpenCode(t)
	setup(t)
	t.Setenv(EnvOpenCodeAddr, addr)
	if err := Start(); err != nil {
		t.Fatalf("start: %v", err)
	}
	defer func() { _ = Stop(false) }()
	if err := Start(); err == nil {
		t.Fatal("expected error starting already-running worker")
	}
}

func TestStatusEndpoint(t *testing.T) {
	r, _ := setup(t)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/agent/worker/status", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("status: %d %s", w.Code, w.Body.String())
	}
	var resp map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	data := resp["data"].(map[string]any)
	if data["running"] != false {
		t.Fatalf("expected running=false, got %v", data["running"])
	}
}

