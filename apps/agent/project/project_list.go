package project

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// listProjects 返回当前用户在当前工作区下的全部 agent 项目，按 id 升序。
// 未选择工作区时返回空列表。
func listProjects(c *gin.Context) {
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	userID := system.CurrentUserID(c)
	projects := []Project{}
	if spaceID > 0 {
		if err := db.Where("user_id = ? AND space_id = ?", userID, spaceID).
			Order("id").Find(&projects).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}
	// 系统预留项目不写数据库，列表时追加虚拟项（id = systemProjectID）。
	projects = append([]Project{{ID: systemProjectID, Name: systemProjectName, Path: systemProjectPath}}, projects...)
	c.JSON(http.StatusOK, gin.H{"data": projects})
}
