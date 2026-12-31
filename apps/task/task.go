package task

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册任务的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/tasks", listTasks)
	engine.POST("/tasks", createTask)
	engine.PUT("/tasks/:id", updateTask)
	engine.DELETE("/tasks/:id", deleteTask)
}
