package flow

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// createFlow 在当前用户下新建流程图。name 必填；graph 可选，
// 缺省时为空画布，提供时必须为含 nodes/edges 数组的 JSON 对象。
func createFlow(c *gin.Context) {
	var req struct {
		Name  string          `json:"name"`
		Graph json.RawMessage `json:"graph"`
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
	graph := emptyGraph
	if len(req.Graph) > 0 {
		if !validGraph(string(req.Graph)) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "graph must be a JSON object with nodes and edges arrays"})
			return
		}
		graph = string(req.Graph)
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	f := Flow{
		UserID: system.CurrentUserID(c),
		Name:   req.Name,
		Graph:  Graph(graph),
	}
	if err := db.Create(&f).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": f.withUTC()})
}
