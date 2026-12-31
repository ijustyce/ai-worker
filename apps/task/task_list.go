package task

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// listTasks 返回当前用户在当前工作区下的全部任务，按 id 升序。
// 未选择工作区时返回空列表。
func listTasks(c *gin.Context) {
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	tasks := []Task{}
	if spaceID > 0 {
		if err := db.Where("user_id = ? AND space_id = ?", system.CurrentUserID(c), spaceID).
			Order("id").Find(&tasks).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}
	out := make([]Task, 0, len(tasks))
	for _, t := range tasks {
		out = append(out, t.withUTC())
	}
	c.JSON(http.StatusOK, gin.H{"data": out})
}
