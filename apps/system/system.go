package system

import "github.com/gin-gonic/gin"

// Handler 在给定路由组下注册系统配置的读写接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/settings", listSettings)
	engine.GET("/settings/:key", getSetting)
	engine.PUT("/settings/:key", setSetting)
}
