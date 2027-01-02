package main

import (
	"embed"
	"io/fs"
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/agent"
	"ai-notes/attachment"
	"ai-notes/blog"
	"ai-notes/flow"
	"ai-notes/loggers"
	"ai-notes/note"
	"ai-notes/share"
	"ai-notes/space"
	"ai-notes/system"
	"ai-notes/task"
	"ai-notes/user"
)

//go:embed all:dist
var frontendAssets embed.FS

func main() {
	r := gin.Default()

	logger, err := loggers.GetLogger("app")
	if err != nil {
		panic(err)
	}

	frontendFS, err := fs.Sub(frontendAssets, "dist")
	if err != nil {
		logger.Err(err).Msg("error while set up dist")
		panic(err)
	}
	fileServer := http.FileServer(http.FS(frontendFS))

	// 健康检查
	r.GET("/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"msg": "ok"})
	})

	// 业务接口统一要求登录（user 包内的 login/register 除外），
	// 鉴权通过后当前用户 ID 会写入上下文供 system 等包使用。
	auth := user.AuthMiddleware()
	blog.Handler(r.Group("/api/blog", auth))
	flow.Handler(r.Group("/api/flow", auth))
	note.Handler(r.Group("/api/note", auth))
	task.Handler(r.Group("/api/task", auth))
	agent.Handler(r.Group("/api/agent", auth))
	share.Handler(r.Group("/api/share", auth))
	space.Handler(r.Group("/api/space", auth))
	system.Handler(r.Group("/api/system", auth))
	attachment.Handler(r.Group("/api/attachment", auth))
	user.Handler(r.Group("/api/user"))

	// 未匹配的后端路径仍返回 JSON；其余请求交给前端，由浏览器路由处理页面刷新。
	r.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path
		if path == "/ping" || path == "/api" || strings.HasPrefix(path, "/api/") {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
			return
		}

		// 真实的静态文件直接返回；不存在的前端路由则回到 index.html，
		// 让 TanStack Router 根据当前 URL 渲染对应页面。
		if path != "/" {
			if _, err := frontendFS.Open(strings.TrimPrefix(path, "/")); err == nil {
				fileServer.ServeHTTP(c.Writer, c.Request)
				return
			}
		}
		c.Request.URL.Path = "/"
		fileServer.ServeHTTP(c.Writer, c.Request)
	})

	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = ":18080"
	}

	defer loggers.OnStop()

	logger.Info().Str("addr", addr).Msg("start server now")
	if err := r.Run(addr); err != nil {
		logger.Err(err).Str("addr", addr).Msg("listen failed")
		panic(err)
	}
}
