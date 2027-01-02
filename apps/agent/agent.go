// Package agent 提供 agent 模块的聚合入口，包含 project 与 task 两个子模块。
package agent

import (
	"github.com/gin-gonic/gin"

	"ai-notes/agent/project"
	"ai-notes/agent/task"
	"ai-notes/agent/worker"
)

// Handler 在给定路由组下注册 agent 项目的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	project.Handler(engine.Group("/projects"))
	task.Handler(engine.Group("/tasks"))
	worker.Handler(engine.Group("/worker"))
}