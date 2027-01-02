package task

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册 agent 任务的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("", listTasks)
	engine.POST("", createTask)
	engine.PUT("/:id", updateTask)
	engine.POST("/:id/move", moveTask)
	engine.DELETE("/:id", deleteTask)
}