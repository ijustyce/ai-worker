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

// Task 任务，隶属于某个工作区和某个用户。Status/Priority 为字符串，
// 取值与前端选项一致（如 "to schedule"、"in progress"）。
// CreatedAt/UpdatedAt 由 GORM 维护，JSON 序列化为 UTC 时间戳。
type Task struct {
	ID        uint       `json:"id"`
	SpaceID   uint       `json:"-" gorm:"not null;default:0;index"`
	UserID    string     `json:"-" gorm:"type:varchar(100);not null;index"`
	Title     string     `json:"title" gorm:"type:varchar(255);not null"`
	Description string    `json:"description" gorm:"type:text"`
	Status    string     `json:"status" gorm:"type:varchar(50);not null;default:'to schedule'"`
	Priority  string     `json:"priority" gorm:"type:varchar(50);not null;default:'low'"`
	DueDate   *time.Time `json:"dueDate"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
}

// validStatuses / validPriorities 与前端可选项保持一致，用于入参校验。
var (
	validStatuses = map[string]bool{
		"to schedule": true,
		"scheduled":   true,
		"in progress": true,
		"done":        true,
		"archived":    true,
	}
	validPriorities = map[string]bool{
		"low":      true,
		"medium":   true,
		"high":     true,
		"critical": true,
	}
)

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
// 当前选中工作区存储于系统配置表（键 currentSpace），与工作区切换器共用。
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

// withUTC 将所有时间字段规范为 UTC，保证 JSON 输出统一为 UTC 时间戳。
func (t Task) withUTC() Task {
	if t.DueDate != nil {
		d := t.DueDate.UTC()
		t.DueDate = &d
	}
	t.CreatedAt = t.CreatedAt.UTC()
	t.UpdatedAt = t.UpdatedAt.UTC()
	return t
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
