package space

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// getCurrent 返回用户当前选择的工作区，未选择时 data 为 null。
// 当前选中工作区存储于系统配置表（键 currentSpace，值为工作区 ID）。
func getCurrent(c *gin.Context) {
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	setting, err := system.GetSetting(system.CurrentUserID(c), system.KeyCurrentSpace)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if setting == nil {
		c.JSON(http.StatusOK, gin.H{"data": nil})
		return
	}
	wsID, err := strconv.ParseUint(setting.Value, 10, 64)
	if err != nil || wsID == 0 {
		c.JSON(http.StatusOK, gin.H{"data": nil})
		return
	}
	var ws Workspace
	if err := db.First(&ws, uint(wsID)).Error; err != nil {
		// 选中的工作区已被删除，视为未选择。
		c.JSON(http.StatusOK, gin.H{"data": nil})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": ws})
}

// setCurrent 选择工作区并写入系统配置记住。
func setCurrent(c *gin.Context) {
	var req struct {
		ID uint `json:"id" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id is required"})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var ws Workspace
	if err := db.First(&ws, req.ID).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	if _, err := system.SetSetting(system.CurrentUserID(c), system.KeyCurrentSpace, strconv.FormatUint(uint64(ws.ID), 10)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": ws})
}
