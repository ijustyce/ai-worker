package attachment

import (
	"github.com/gin-gonic/gin"
)

// Handler 在给定路由组下注册附件的上传、列表与删除接口。
func Handler(engine *gin.RouterGroup) {
	engine.GET("/attachments", listAttachments)
	engine.POST("/attachments", createAttachment)
	engine.DELETE("/attachments/:id", deleteAttachment)
	engine.GET("/attachments/:id/download", downloadAttachment)
	engine.GET("/attachments/:id/thumbnail", downloadThumbnail)
	engine.POST("/attachments/scan-orphans", scanOrphan)
	engine.DELETE("/attachments/orphans", purgeOrphan)
}
