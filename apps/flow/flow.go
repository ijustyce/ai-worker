package flow

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册流程图的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/flows", listFlows)
	engine.POST("/flows", createFlow)
	engine.GET("/flows/:id", getFlow)
	engine.PUT("/flows/:id", updateFlow)
	engine.DELETE("/flows/:id", deleteFlow)
}
