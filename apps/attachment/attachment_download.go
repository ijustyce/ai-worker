package attachment

import (
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// findAttachment 按路由 ID 查询当前用户的附件；includeDeleted=true 时也包含已软删除的附件。
func findAttachment(c *gin.Context) (Attachment, bool) {
	id, ok := parseID(c)
	if !ok {
		return Attachment{}, false
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return Attachment{}, false
	}
	query := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c))
	if c.Query("includeDeleted") == "true" {
		query = query.Where("deleted IN ?", []bool{false, true})
	} else {
		query = query.Where("deleted = ?", false)
	}
	var a Attachment
	if err := query.First(&a).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "attachment not found"})
		return Attachment{}, false
	}
	return a, true
}

// downloadAttachment 按 ID 返回附件文件内容（软删除的不可下载）。
// Content-Disposition 使用自动生成文件名中的文件名。
func downloadAttachment(c *gin.Context) {
	a, ok := findAttachment(c)
	if !ok {
		return
	}
	storedPath := filepath.Join(storageDir(), filepath.FromSlash(a.Filename))
	if _, err := os.Stat(storedPath); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "file missing on disk"})
		return
	}
	c.File(storedPath)
}

// downloadThumbnail 按 ID 返回附件缩略图。缺失缩略图时若原图为图片则即时补生成；
// 非图片或生成失败返回 404。
func downloadThumbnail(c *gin.Context) {
	a, ok := findAttachment(c)
	if !ok {
		return
	}
	if a.ThumbnailFilename == "" {
		if thumb, generated := ensureThumbnail(a); generated {
			a.ThumbnailFilename = thumb
		} else {
			c.JSON(http.StatusNotFound, gin.H{"error": "no thumbnail"})
			return
		}
	}
	storedPath := filepath.Join(storageDir(), filepath.FromSlash(a.ThumbnailFilename))
	if _, err := os.Stat(storedPath); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "thumbnail missing on disk"})
		return
	}
	c.File(storedPath)
}

// ensureThumbnail 为图片类附件补生成缩略图并更新记录；返回相对文件名与是否成功。
// 非图片类型、原文件缺失或生成失败时返回 ("", false)。
func ensureThumbnail(a Attachment) (string, bool) {
	if !thumbnailTypes[a.Type] {
		return "", false
	}
	db, err := getDB()
	if err != nil {
		return "", false
	}
	srcPath := filepath.Join(storageDir(), filepath.FromSlash(a.Filename))
	if _, err := os.Stat(srcPath); err != nil {
		return "", false
	}
	thumbRel := thumbFilename(a.Filename)
	if err := saveThumbnail(srcPath, filepath.Join(storageDir(), filepath.FromSlash(thumbRel))); err != nil {
		return "", false
	}
	db.Model(&Attachment{}).Where("id = ?", a.ID).Update("thumbnail_filename", thumbRel)
	return thumbRel, true
}
