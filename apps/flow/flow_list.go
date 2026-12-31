package flow

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// listFlows 返回当前用户的全部流程图，按更新时间倒序（类似文件列表）。
// 可选查询参数 q 按名称模糊匹配。
func listFlows(c *gin.Context) {
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	query := db.Where("user_id = ?", system.CurrentUserID(c))
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		query = query.Where("name LIKE ?", "%"+q+"%")
	}
	flows := []Flow{}
	if err := query.Order("updated_at DESC").Order("id DESC").Find(&flows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	out := make([]Flow, 0, len(flows))
	for _, f := range flows {
		out = append(out, f.withUTC())
	}
	c.JSON(http.StatusOK, gin.H{"data": out})
}
