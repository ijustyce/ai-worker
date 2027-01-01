package project

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// createProject 在当前用户的当前工作区下新建 agent 项目。
// name 必填；path 可选。
func createProject(c *gin.Context) {
	var req struct {
		Name string `json:"name"`
		Path string `json:"path"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name is required"})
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
	userID := system.CurrentUserID(c)
	nextID, err := nextUserProjectID(db, userID, spaceID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	p := Project{
		ID:      nextID,
		SpaceID: spaceID,
		UserID:  userID,
		Name:    req.Name,
		Path:    strings.TrimSpace(req.Path),
	}
	if err := db.Create(&p).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": p})
}
