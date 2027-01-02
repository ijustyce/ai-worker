package worker

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册 worker 控制接口：启动、停止与状态查询。
func Handler(engine *gin.RouterGroup) {
	engine.POST("/start", start)
	engine.POST("/stop", stop)
	engine.GET("/status", status)
}

func start(c *gin.Context) {
	if err := Start(); err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"running": true}})
}

func stop(c *gin.Context) {
	var req struct {
		Force bool `json:"force"`
	}
	if c.Request.ContentLength > 0 {
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
			return
		}
	}
	if err := Stop(req.Force); err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"running": false}})
}

func status(c *gin.Context) {
	running, pending := Status()
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"running": running, "pending": pending}})
}