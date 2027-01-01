package project

import (
	"errors"
	"net/http"
	"strconv"
	"sync"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
	"ai-notes/system"
)

// Project agent 项目，隶属于某个工作区和某个用户。
// Name 为项目名，Path 为项目路径。
type Project struct {
	ID      uint   `json:"id"`
	SpaceID uint   `json:"-" gorm:"not null;default:0;index"`
	UserID  string `json:"-" gorm:"type:varchar(100);not null;index"`
	Name    string `json:"name" gorm:"type:varchar(255);not null"`
	Path    string `json:"path" gorm:"type:varchar(500);not null;default:''"`
}

const (
	// reservedIDLimit 预留 ID 上限：id 从 100 开始，前 100 个 id 预留给系统项目。
	reservedIDLimit = 100
	// systemProjectName 系统预留项目名称（开启新会话）。
	systemProjectName = "系统-开启新会话"
	// systemProjectPath 系统预留项目路径。
	systemProjectPath = "system:new-session"
)

// nextUserProjectID 返回当前用户+工作区下一个用户项目的 ID，保证 >= reservedIDLimit。
func nextUserProjectID(tx *gorm.DB, userID string, spaceID uint) (uint, error) {
	var maxID uint
	if err := tx.Model(&Project{}).Where("user_id = ? AND space_id = ?", userID, spaceID).
		Select("COALESCE(MAX(id), 0)").Scan(&maxID).Error; err != nil {
		return 0, err
	}
	if maxID < reservedIDLimit {
		return reservedIDLimit, nil
	}
	return maxID + 1, nil
}

// systemProjectID 系统预留项目的 ID（内置，不写入数据库，仅在列表返回时追加）。
const systemProjectID = 1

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
		dbErr = db.AutoMigrate(&Project{})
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

// parseID 解析路由中的项目 ID。
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return 0, false
	}
	return uint(id), true
}

// respondNotFound 在记录不存在时返回 404，其他错误返回 500。
func respondNotFound(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
