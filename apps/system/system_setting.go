package system

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// listSettings 返回当前用户的全部配置。
func listSettings(c *gin.Context) {
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	settings := []Setting{}
	if err := db.Where("user_id = ?", CurrentUserID(c)).Order("key").Find(&settings).Error; err != nil {
		respondErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": settings})
}

// getSetting 按 key 读取配置，未设置时 data 为 null。
func getSetting(c *gin.Context) {
	s, err := GetSetting(CurrentUserID(c), c.Param("key"))
	if err != nil {
		respondErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": s})
}

// setSetting 按 key 写入或更新配置，value 允许为空字符串。
func setSetting(c *gin.Context) {
	var req struct {
		Value string `json:"value"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "value is required"})
		return
	}
	s, err := SetSetting(CurrentUserID(c), c.Param("key"), req.Value)
	if err != nil {
		respondErr(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": s})
}
