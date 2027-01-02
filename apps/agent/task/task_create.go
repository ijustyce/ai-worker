package task

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// createTask 在当前用户的当前工作区下新建任务。
// status 缺省时为 "to do"，且必须为合法取值。
func createTask(c *gin.Context) {
	var req struct {
		ProjectID   uint   `json:"projectId"`
		Title       string `json:"title"`
		Description string `json:"description"`
		Status      string `json:"status"`
		NewSession  bool   `json:"newSession"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.Status == "" {
		req.Status = "to do"
	}
	if !validStatuses[req.Status] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid status"})
		return
	}

	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if spaceID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace not selected"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	// 新建任务排在列表末尾：以当前工作区下的任务数量作为排序值。
	var count int64
	if err := db.Model(&Task{}).
		Where("user_id = ? AND space_id = ?", system.CurrentUserID(c), spaceID).
		Count(&count).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	t := Task{
		SpaceID:     spaceID,
		UserID:      system.CurrentUserID(c),
		ProjectID:   req.ProjectID,
		Title:       req.Title,
		Description: req.Description,
		Status:      req.Status,
		NewSession:  req.NewSession,
		Sort:        int(count),
	}
	if err := db.Create(&t).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": t})
}
