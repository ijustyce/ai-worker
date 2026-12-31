package flow

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// deleteFlow 按 ID 删除当前用户的流程图；不存在或不属于该用户时返回 404。
func deleteFlow(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).Delete(&Flow{})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "flow not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": id}})
}
