package space

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// deleteWorkspace 删除工作区；若其正被选中则同时清除系统配置中的当前选择。
func deleteWorkspace(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Delete(&Workspace{}, id)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "workspace not found"})
		return
	}
	setting, err := system.GetSetting(system.CurrentUserID(c), system.KeyCurrentSpace)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if setting != nil && setting.Value == strconv.FormatUint(uint64(id), 10) {
		if err := system.DeleteSetting(setting.UserID, setting.Key); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": id}})
}
