package space

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

// updateWorkspace 重命名工作区。
func updateWorkspace(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req Workspace
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name is required"})
		return
	}
	req.Name = strings.TrimSpace(req.Name)

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var ws Workspace
	if err := db.First(&ws, id).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	var count int64
	if err := db.Model(&Workspace{}).Where("name = ? AND id <> ?", req.Name, id).Count(&count).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if count > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "workspace name already exists"})
		return
	}
	ws.Name = req.Name
	if err := db.Save(&ws).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": ws})
}
