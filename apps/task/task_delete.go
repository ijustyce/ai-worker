package task

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/attachment"
	"ai-notes/system"
)

// deleteTask 按 ID 删除当前用户的任务；不存在或不属于该用户时返回 404。
func deleteTask(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).Delete(&Task{})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}
	// 任务删除后，将其关联的附件标记为已删除（软删除）。
	_ = attachment.MarkDeletedByRef(uint(id))
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": id}})
}
