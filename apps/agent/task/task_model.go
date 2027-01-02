package task

import (
	"errors"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
	"ai-notes/system"
)

// Task agent 任务，隶属于某个工作区、某个用户，可关联一个 agent 项目。
// Status 取值与前端选项一致："to do" / "in progress" / "done" / "archived"。
// worker 执行完成后回写 Cost/BeginAt/CompletedAt/Takes/Tokens/Speed。
type Task struct {
	ID          uint       `json:"id"`
	SpaceID     uint       `json:"-" gorm:"not null;default:0;index"`
	UserID      string     `json:"-" gorm:"type:varchar(100);not null;index"`
	ProjectID   uint       `json:"projectId" gorm:"not null;default:0;index"`
	Title       string     `json:"title" gorm:"type:varchar(255);not null"`
	Description string     `json:"description" gorm:"type:text"`
	Status      string     `json:"status" gorm:"type:varchar(50);not null;default:'to do'"`
	// NewSession 为 true 时任务在新会话中执行，默认为 false。
	NewSession bool       `json:"newSession" gorm:"not null;default:false"`
	Sort        int        `json:"sort" gorm:"not null;default:0;index"`
	Cost        float64    `json:"cost" gorm:"not null;default:0"`
	BeginAt     *time.Time `json:"beginAt"`
	CompletedAt *time.Time `json:"completedAt"`
	Takes       float64    `json:"takes" gorm:"not null;default:0"`
	Tokens      int        `json:"tokens" gorm:"not null;default:0"`
	Speed       float64    `json:"speed" gorm:"not null;default:0"`
}

// TableName 使用独立的表，避免与待办（apps/task）的 Task 共享 tasks 表导致数据混叠。
func (Task) TableName() string { return "agent_tasks" }

// validStatuses 与前端可选项保持一致，用于入参校验。
var validStatuses = map[string]bool{
	"to do":       true,
	"in progress": true,
	"done":        true,
	"archived":    true,
}

var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

// getDB 按环境变量惰性建立数据库连接，并在首次使用时迁移表结构。
func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		var err error
		db, err = appdb.OpenFromEnv()
		if err != nil {
			dbErr = err
			return
		}
		dbErr = db.AutoMigrate(&Task{})
	})
	return db, dbErr
}

// currentSpaceID 返回请求用户当前选中的工作区 ID；未选择时为 0。
func currentSpaceID(c *gin.Context) (uint, error) {
	setting, err := system.GetSetting(system.CurrentUserID(c), system.KeyCurrentSpace)
	if err != nil {
		return 0, err
	}
	if setting == nil {
		return 0, nil
	}
	id, err := strconv.ParseUint(setting.Value, 10, 64)
	if err != nil || id == 0 {
		return 0, nil
	}
	return uint(id), nil
}

// parseID 解析路由中的任务 ID。
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid task id"})
		return 0, false
	}
	return uint(id), true
}

// respondNotFound 在记录不存在时返回 404，其他错误返回 500。
func respondNotFound(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
