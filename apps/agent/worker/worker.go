// Package worker 实现 agent worker：轮询 agent_tasks 表中待办任务，
// 逐个发送给 OpenCode 桌面客户端执行，并回写执行统计（耗时、tokens、cost）。
package worker

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"

	"ai-notes/agent/project"
	"ai-notes/agent/task"
	appdb "ai-notes/gorm"
)

const (
	// systemProjectID 与 agent/project 包一致："系统-开启新会话" 项目的保留 ID。
	systemProjectID = uint(1)
	// pollInterval worker 轮询间隔。
	pollInterval = 3 * time.Second
	// idleTimeout 单个任务等待 OpenCode 会话完成的最长时间。
	idleTimeout = 300 * time.Minute
)

// errNotRunning 停止未运行的 worker 时返回。
var errNotRunning = errors.New("worker is not running")

// errAlreadyRunning 启动已在运行的 worker 时返回。
var errAlreadyRunning = errors.New("worker is already running")

// Runner 管理 worker 生命周期；全局并发为 1，同一用户的任务串行执行。
type Runner struct {
	mu      sync.Mutex
	running bool
	cancel  context.CancelFunc
}

var runner Runner

// Start 启动 worker goroutine；OPENCODE_ADDR 未设置或已在运行时返回错误。
func Start() error {
	runner.mu.Lock()
	defer runner.mu.Unlock()
	if runner.running {
		return errAlreadyRunning
	}
	addr := os.Getenv(EnvOpenCodeAddr)
	if addr == "" {
		return fmt.Errorf("%s is not set", EnvOpenCodeAddr)
	}
	runner.running = true
	ctx, cancel := context.WithCancel(context.Background())
	runner.cancel = cancel
	go run(ctx, addr)
	return nil
}

// Stop 停止 worker。force=false 时等待当前周期执行完毕后退出；
// force=true 时立即取消正在进行的任务等待。
func Stop(force bool) error {
	runner.mu.Lock()
	defer runner.mu.Unlock()
	if !runner.running {
		return errNotRunning
	}
	if force && runner.cancel != nil {
		runner.cancel()
	}
	runner.running = false
	return nil
}

// Status 返回 worker 运行状态与待办任务数。
func Status() (running bool, pending int64) {
	runner.mu.Lock()
	running = runner.running
	runner.mu.Unlock()
	db, err := getDB()
	if err != nil {
		return running, 0
	}
	db.Model(taskEntity{}).Where("status = ?", "to do").Count(&pending)
	return running, pending
}

// run 是 worker 主循环：每 pollInterval 拉取一批待办任务，按用户分组串行执行。
func run(ctx context.Context, addr string) {
	client := newOpenCodeClient(addr)
	defer func() {
		runner.mu.Lock()
		runner.running = false
		runner.cancel = nil
		runner.mu.Unlock()
	}()
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			processOnce(client)
		}
	}
}

// processOnce 拉取一轮待办任务并执行；单个任务失败不影响其余任务。
func processOnce(client *opencodeClient) {
	db, err := getDB()
	if err != nil {
		log.Printf("worker: db unavailable: %v", err)
		return
	}
	tasks := []taskEntity{}
	if err := db.Where("status = ?", "to do").Order("id").Limit(10).Find(&tasks).Error; err != nil {
		log.Printf("worker: query tasks: %v", err)
		return
	}
	// 同一用户的任务串行执行；用户之间也串行（全局并发 1）。
	for _, t := range tasks {
		// 领取：原子置为 in progress，避免重复处理。
		result := db.Model(taskEntity{}).Where("id = ? AND status = ?", t.ID, "to do").
			Update("status", "in progress")
		if result.Error != nil || result.RowsAffected == 0 {
			continue
		}
		begin := time.Now()
		stats, execErr := executeTask(client, t)
		updates := map[string]any{"begin_at": begin.UTC()}
		if execErr != nil {
			log.Printf("worker: task %d failed: %v", t.ID, execErr)
			updates["status"] = "to do" // 失败回退为待办，等待下轮重试
			updates["begin_at"] = begin.UTC()
			db.Model(taskEntity{}).Where("id = ?", t.ID).Updates(updates)
			continue
		}
		takes := time.Since(begin).Seconds()
		tokens := stats.tokens
		speed := 0.0
		if takes > 0 {
			speed = float64(tokens) / takes
		}
		db.Model(taskEntity{}).Where("id = ?", t.ID).Updates(map[string]any{
			"status":       "done",
			"begin_at":     begin.UTC(),
			"completed_at": time.Now().UTC(),
			"takes":        takes,
			"tokens":       tokens,
			"speed":        speed,
			"cost":         stats.cost,
		})
	}
}

// taskStats 任务执行统计。
type taskStats struct {
	tokens int
	cost   float64
}

// executeTask 在 OpenCode 中执行单个任务：创建/复用会话、发送 prompt、
// 等待会话完成并汇总 tokens。返回错误表示执行失败。
func executeTask(client *opencodeClient, t taskEntity) (taskStats, error) {
	var stats taskStats

	// 项目工作目录：系统项目（id=1）无目录，用当前目录。
	directory := ""
	var project project.Project
	result := db.Where("id = ?", t.ProjectID).First(&project)
	if result.Error != nil && !errors.Is(result.Error, gorm.ErrRecordNotFound) {
		return stats, result.Error
	}
	if project.Path != "" {
		directory = project.Path
	}
	if directory == "" {
		return stats, errors.New("directory is empty")
	}

	// 系统项目：每个任务使用新会话，先关闭旧会话避免上下文暴涨。
	sessionID := clientSessionID()
	if t.ProjectID == systemProjectID {
		if sessionID != "" {
			setClientSessionID("")
			// client.deleteSession(sessionID)
		}
		return stats, nil
	} else if sessionID == "" {
		newID, err := client.createSession(t.Title, directory)
		if err != nil {
			return stats, err
		}
		sessionID = newID
		setClientSessionID(sessionID)
	}

	// prompt 文本优先取任务描述，无描述时用标题；另附图片附件。
	promptText := t.Description
	if strings.TrimSpace(promptText) == "" {
		promptText = t.Title
	}
	parts := []part{{Type: "text", Text: promptText}}
	for _, img := range taskImages(t) {
		p, err := imagePart(img)
		if err != nil {
			log.Printf("worker: skip image %s: %v", img, err)
			continue
		}
		parts = append(parts, p)
	}

	if err := client.promptAsync(sessionID, parts, directory); err != nil {
		return stats, err
	}

	// 等待会话完成，并汇总 tokens。
	deadline := time.Now().Add(idleTimeout)
	for time.Now().Before(deadline) {
		if client.sessionIdle(sessionID) {
			break
		}
		time.Sleep(pollInterval)
	}
	stats.tokens, stats.cost = client.messageStats(sessionID)
	return stats, nil
}

// taskImages 返回任务关联的附件文件路径列表（仅图片）。
func taskImages(t taskEntity) []string {
	db := dbModel()
	type attachmentRow struct {
		Filename string
		Type     string
		Deleted  bool
	}
	rows := []attachmentRow{}
	db.Table("attachments").Where("ref_id = ? AND deleted = ?", t.ID, false).Find(&rows)
	paths := make([]string, 0, len(rows))
	dir := attachmentDir()
	for _, r := range rows {
		paths = append(paths, dir+"/"+r.Filename)
	}
	return paths
}

// clientSessionID 返回当前 OpenCode 会话 ID。
func clientSessionID() string {
	sessionMu.Lock()
	defer sessionMu.Unlock()
	return currentSessionID
}

// setClientSessionID 记录当前 OpenCode 会话 ID。
func setClientSessionID(id string) {
	sessionMu.Lock()
	currentSessionID = id
	sessionMu.Unlock()
}

var (
	sessionMu        sync.Mutex
	currentSessionID string
)

// taskEntity 映射 agent_tasks 表，避免依赖 agent/task 包。
type taskEntity struct {
	ID          uint   `gorm:"column:id"`
	ProjectID   uint   `gorm:"column:project_id"`
	Title       string `gorm:"column:title"`
	Description string `gorm:"column:description"`
}

func (taskEntity) TableName() string { return "agent_tasks" }

// dbModel 返回任务表模型；数据库不可用时返回一个禁用查询的对象。
func dbModel() *gorm.DB {
	db, err := getDB()
	if err != nil {
		log.Printf("worker: db unavailable: %v", err)
		return nil
	}
	return db
}

// getDB 按环境变量惰性建立数据库连接。
var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		db, dbErr = appdb.OpenFromEnv()
		if dbErr == nil {
			// 确保依赖表存在（其他包的独立进程不会触发迁移）。
			dbErr = db.AutoMigrate(&task.Task{}, &project.Project{})
		}
	})
	return db, dbErr
}

// attachmentDir 附件存储目录，与 attachment 包一致。
func attachmentDir() string {
	if dir := os.Getenv("ATTACHMENT_DIR"); dir != "" {
		return dir
	}
	return "data/attachments"
}
