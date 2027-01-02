package task

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// updateTask 按 ID 部分更新当前用户的任务；仅更新请求中出现的字段。
func updateTask(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		ProjectID   *uint   `json:"projectId"`
		Title       *string `json:"title"`
		Description *string `json:"description"`
		Status      *string `json:"status"`
		NewSession  *bool   `json:"newSession"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.Status != nil && !validStatuses[*req.Status] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid status"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var t Task
	if err := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).First(&t).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	if req.ProjectID != nil {
		t.ProjectID = *req.ProjectID
	}
	if req.Title != nil {
		t.Title = *req.Title
	}
	if req.Description != nil {
		t.Description = *req.Description
	}
	if req.Status != nil {
		t.Status = *req.Status
	}
	if req.NewSession != nil {
		t.NewSession = *req.NewSession
	}
	if err := db.Save(&t).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": t})
}
