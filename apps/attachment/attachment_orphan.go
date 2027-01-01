package attachment

import (
	"log/slog"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// scanOrphan 残留扫描：检查当前用户当前工作区内未删除的附件所关联的任务
// （source=1，refId 对应 agent 任务）是否仍存在；不存在则将该附件标记为已删除。
// refId 为 0 的附件没有关联任务，不参与扫描。
func scanOrphan(c *gin.Context) {
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}

	userID := system.CurrentUserID(c)
	attachments := []Attachment{}
	if err := db.Where("user_id = ? AND space_id = ? AND deleted = ? AND ref_id > 0",
		userID, spaceID, false).Find(&attachments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	scanned := len(attachments)

	// 收集全部关联任务 ID，一次性查询哪些任务仍然存在（限定当前用户）。
	refIDs := make([]uint, 0, len(attachments))
	for _, a := range attachments {
		refIDs = append(refIDs, a.RefID)
	}
	existing := []uint{}
	if err := db.Table("agent_tasks").Where("id IN ? AND user_id = ?", refIDs, userID).
		Pluck("id", &existing).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	existingSet := make(map[uint]bool, len(existing))
	for _, id := range existing {
		existingSet[id] = true
	}

	// 关联任务已不存在的附件 ID；批量软删除。
	missing := make([]uint, 0, len(refIDs))
	for _, id := range refIDs {
		if !existingSet[id] {
			missing = append(missing, id)
		}
	}
	marked := 0
	if len(missing) > 0 {
		res := db.Model(&Attachment{}).Where("ref_id IN ? AND deleted = ?", missing, false).
			Update("deleted", true)
		if res.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
			return
		}
		marked = int(res.RowsAffected)
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"scanned": scanned, "marked": marked}})
}

// purgeOrphan 残留删除：将当前用户当前工作区内已标记为删除的附件从数据表和
// 本地磁盘（原文件与缩略图）中彻底移除；若某附件目录在移除后已空，则一并删除。
func purgeOrphan(c *gin.Context) {
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}

	attachments := []Attachment{}
	if err := db.Where("user_id = ? AND space_id = ? AND deleted = ?",
		system.CurrentUserID(c), spaceID, true).Find(&attachments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	dir := storageDir()
	dirs := make(map[string]bool, len(attachments))
	for _, a := range attachments {
		// 先移除磁盘文件；文件缺失不算失败（可能已被手动清理）。
		removeFile(filepath.Join(dir, filepath.FromSlash(a.Filename)), dirs)
		if a.ThumbnailFilename != "" {
			removeFile(filepath.Join(dir, filepath.FromSlash(a.ThumbnailFilename)), dirs)
		}
	}
	// 文件移除后，清理已无附件的空目录。
	for d := range dirs {
		os.Remove(d)
	}

	deleted := 0
	if len(attachments) > 0 {
		res := db.Where("user_id = ? AND space_id = ? AND deleted = ?",
			system.CurrentUserID(c), spaceID, true).Delete(&Attachment{})
		if res.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": res.Error.Error()})
			return
		}
		deleted = int(res.RowsAffected)
	}
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"purged": deleted}})
}

// removeFile 删除文件，并将其所在目录记入 dirs；文件不存在时静默返回。
func removeFile(path string, dirs map[string]bool) {
	if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
		// 仅磁盘清理失败不阻断流程，日志留痕即可。
		slog.Warn("failed to remove attachment file", "path", path, "error", err)
	} else if err == nil {
		dirs[filepath.Dir(path)] = true
	}
}
