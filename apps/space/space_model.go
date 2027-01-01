package space

import (
	"errors"
	"net/http"
	"strconv"
	"sync"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
)

// Workspace 工作区，当前属性仅有名称。SortOrder 用于自定义排序，越小越靠前。
type Workspace struct {
	ID        uint   `json:"id"`
	Name      string `json:"name" gorm:"type:varchar(100);not null;uniqueIndex"`
	SortOrder int    `json:"-" gorm:"not null;default:0;index"`
}

var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

// ResetDBForTest 重置包级数据库缓存，供其他包的测试在每个用例前切换到独立的临时库。
func ResetDBForTest() {
	dbOnce = sync.Once{}
	db = nil
	dbErr = nil
}
func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		var err error
		db, err = appdb.OpenFromEnv()
		if err != nil {
			dbErr = err
			return
		}
		dbErr = db.AutoMigrate(&Workspace{})
	})
	return db, dbErr
}

// parseID 解析路由中的工作区 ID。
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid workspace id"})
		return 0, false
	}
	return uint(id), true
}

// respondNotFound 在记录不存在时返回 404，其他错误返回 500。
func respondNotFound(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "workspace not found"})
		return
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
