package attachment

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// listAttachments 列出当前用户当前工作区下的附件；可按来源/业务 ID 过滤。
// 支持分页（page/pageSize 查询参数，page 从 1 开始）；includeDeleted=true 时
// 包含已软删除的附件。
func listAttachments(c *gin.Context) {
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

	query := db.Where("user_id = ? AND space_id = ?",
		system.CurrentUserID(c), spaceID)
	if c.Query("includeDeleted") != "true" {
		query = query.Where("deleted = ?", false)
	}
	if source := c.Query("source"); source != "" {
		n, err := strconv.Atoi(source)
		if err != nil || n <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid source"})
			return
		}
		query = query.Where("source = ?", n)
	}
	if refID := c.Query("refId"); refID != "" {
		n, err := strconv.ParseUint(refID, 10, 64)
		if err != nil || n == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid refId"})
			return
		}
		query = query.Where("ref_id = ?", n)
	}

	// 分页：page 从 1 开始，pageSize 默认 24，上限 100。
	page := defaultIntParam(c.Query("page"), 1)
	if page < 1 {
		page = 1
	}
	pageSize := defaultIntParam(c.Query("pageSize"), 24)
	if pageSize < 1 {
		pageSize = 24
	}
	if pageSize > 100 {
		pageSize = 100
	}

	total := int64(0)
	if err := query.Model(&Attachment{}).Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	attachments := []Attachment{}
	if spaceID > 0 {
		if err := query.Order("deleted DESC").Order("id DESC").
			Offset((page - 1) * pageSize).
			Limit(pageSize).
			Find(&attachments).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}
	out := make([]Attachment, 0, len(attachments))
	for _, a := range attachments {
		out = append(out, a.withUTC())
	}
	c.JSON(http.StatusOK, gin.H{
		"data":     out,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// defaultIntParam 解析整型查询参数，缺省或非法时返回默认值。
func defaultIntParam(value string, def int) int {
	if value == "" {
		return def
	}
	n, err := strconv.Atoi(value)
	if err != nil {
		return def
	}
	return n
}
