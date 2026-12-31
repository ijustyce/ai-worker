package note

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// createNote 在当前用户的当前工作区下新建笔记。Content 为 Markdown 文本，可缺省。
func createNote(c *gin.Context) {
	var req struct {
		Title   string `json:"title"`
		Content string `json:"content"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "title is required"})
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
	n := Note{
		SpaceID: spaceID,
		UserID:  system.CurrentUserID(c),
		Title:   req.Title,
		Content: req.Content,
	}
	if err := db.Create(&n).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": n.withUTC()})
}
