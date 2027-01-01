package attachment

import (
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// createAttachment 接收 multipart 文件上传，保存到存储目录并登记一条附件记录。
// 表单字段：file（必填）；source/refId 可选。
func createAttachment(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
		return
	}
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if spaceID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace not selected"})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}

	// 文件名自动生成：存储路径/yearmonth/随机文件名.扩展名；数据库只存相对部分。
	ext := strings.TrimPrefix(filepath.Ext(fileHeader.Filename), ".")
	filename := generateFilename(strings.ToLower(ext))
	storedPath := filepath.Join(storageDir(), filepath.FromSlash(filename))
	if err := ensureDir(filepath.Dir(storedPath)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if err := c.SaveUploadedFile(fileHeader, storedPath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	a := Attachment{
		Source:   SourceProjectTask,
		Filename: filename,
		Type:     fileType(fileHeader.Filename),
		SpaceID:  spaceID,
		UserID:   system.CurrentUserID(c),
		RefID:    0,
	}
	// 图片附件自动生成缩略图；非图片或解析失败不影响上传本身。
	if thumbnailTypes[a.Type] {
		thumbRel := thumbFilename(filename)
		thumbPath := filepath.Join(storageDir(), filepath.FromSlash(thumbRel))
		if err := saveThumbnail(storedPath, thumbPath); err == nil {
			a.ThumbnailFilename = thumbRel
		}
	}
	if refID := c.PostForm("refId"); refID != "" {
		n, ok := parseUint(c, refID)
		if !ok {
			return
		}
		a.RefID = n
	}
	if err := db.Create(&a).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": a.withUTC()})
}

// deleteAttachment 软删除附件：标记 deleted=true 但不移除磁盘文件。
func deleteAttachment(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	res := db.Model(&Attachment{}).
		Where("id = ? AND user_id = ? AND deleted = ?", id, system.CurrentUserID(c), false).
		Update("deleted", true)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "attachment not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"id": id}})
}

// ensureDir 递归创建目录（权限 0o755）。
func ensureDir(dir string) error {
	return os.MkdirAll(dir, 0o755)
}

// parseUint 解析正整数表单值，非法时返回 400 并置 ok=false。
func parseUint(c *gin.Context, s string) (uint, bool) {
	n, err := strconv.ParseUint(s, 10, 64)
	if err != nil || n == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid refId"})
		return 0, false
	}
	return uint(n), true
}
