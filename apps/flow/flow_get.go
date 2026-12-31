package flow

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// getFlow 按 ID 返回单个流程图；不存在或不属于该用户时返回 404。
func getFlow(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var f Flow
	if err := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).First(&f).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": f.withUTC()})
}
