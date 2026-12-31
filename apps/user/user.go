package user

import "github.com/gin-gonic/gin"

// Handler 在给定路由组下注册用户系统接口：
//   - POST /login      登录（用户名或邮箱 + 密码），记录登录终端（IP、UA、时间）
//   - POST /register   注册新用户，成功后直接返回登录会话
//   - POST /refresh    使用 refresh 令牌换发新的 access + refresh 令牌
//   - GET  /sessions   当前用户的登录设备列表（需登录）
//   - DELETE /sessions/:id 踢下线指定设备，吊销其会话（需登录）
//   - GET  /me         当前登录用户（需登录）
//   - PUT  /account    修改账号名、邮箱和语言（需登录，换发新令牌）
//   - PUT  /password   修改密码（需登录，旧令牌失效并换发新令牌）
//
// 多设备登录时每台设备持有独立的会话（user_sessions 表记录），
// 令牌刷新与吊销按会话独立进行，互不覆盖。
func Handler(engine *gin.RouterGroup) {
	auth := AuthMiddleware()
	engine.POST("/login", login)
	engine.POST("/register", register)
	engine.POST("/refresh", refreshSession)
	engine.GET("/sessions", auth, listSessions)
	engine.DELETE("/sessions/:id", auth, revokeSession)
	engine.GET("/me", auth, currentUser)
	engine.PUT("/account", auth, updateAccount)
	engine.PUT("/password", auth, changePassword)
}
