package project

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// deleteProject 按 ID 删除当前用户的 agent 项目；不存在或不属于该用户时返回 404。
func deleteProject(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Where("id = ? AND user_id = ? AND id >= ?", id, system.CurrentUserID(c), reservedIDLimit).Delete(&Project{})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": id}})
}
