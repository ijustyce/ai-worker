package space

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册工作区增删改查、排序及当前选中工作区接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/workspaces", listWorkspaces)
	engine.POST("/workspaces", createWorkspace)
	engine.PUT("/workspaces/order", reorderWorkspaces)
	engine.PUT("/workspaces/:id", updateWorkspace)
	engine.DELETE("/workspaces/:id", deleteWorkspace)
	engine.GET("/current", getCurrent)
	engine.PUT("/current", setCurrent)
}
