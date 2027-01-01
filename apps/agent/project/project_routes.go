package project

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册 agent 项目的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("", listProjects)
	engine.POST("", createProject)
	engine.PUT("/:id", updateProject)
	engine.DELETE("/:id", deleteProject)
}
