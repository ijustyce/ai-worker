package flow

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// updateFlow 按 ID 部分更新当前用户的流程图；仅更新请求中出现的字段。
// name 提供时不能为空；graph 提供时必须为含 nodes/edges 数组的 JSON 对象。
func updateFlow(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Name  *string          `json:"name"`
		Graph *json.RawMessage `json:"graph"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.Name != nil && strings.TrimSpace(*req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name cannot be empty"})
		return
	}
	if req.Graph != nil && !validGraph(string(*req.Graph)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "graph must be a JSON object with nodes and edges arrays"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var f Flow
	if err := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).First(&f).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	if req.Name != nil {
		f.Name = strings.TrimSpace(*req.Name)
	}
	if req.Graph != nil {
		f.Graph = Graph(string(*req.Graph))
	}
	if err := db.Save(&f).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": f.withUTC()})
}
