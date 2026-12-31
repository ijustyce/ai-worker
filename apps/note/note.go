package note

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册笔记的增删改查接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/notes", listNotes)
	engine.POST("/notes", createNote)
	engine.PUT("/notes/:id", updateNote)
	engine.DELETE("/notes/:id", deleteNote)
}
