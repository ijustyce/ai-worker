package space

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// listWorkspaces 返回全部工作区，按 sortOrder 升序（同值按 id）。
func listWorkspaces(c *gin.Context) {
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	workspaces := []Workspace{}
	if err := db.Order("sort_order").Order("id").Find(&workspaces).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": workspaces})
}
