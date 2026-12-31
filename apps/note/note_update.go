package note

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// updateNote 按 ID 部分更新当前用户的笔记；仅更新请求中出现的字段。
// title 提供时不能为空；favorite 提供时同步维护 FavoriteAt（取消收藏时清空）。
func updateNote(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Title    *string `json:"title"`
		Content  *string `json:"content"`
		Favorite *bool   `json:"favorite"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request body"})
		return
	}
	if req.Title != nil && strings.TrimSpace(*req.Title) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "title cannot be empty"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	var n Note
	if err := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).First(&n).Error; err != nil {
		respondNotFound(c, err)
		return
	}
	if req.Title != nil {
		n.Title = strings.TrimSpace(*req.Title)
	}
	if req.Content != nil {
		n.Content = *req.Content
	}
	if req.Favorite != nil {
		n.Favorite = *req.Favorite
		if *req.Favorite {
			now := nowUTC()
			n.FavoriteAt = &now
		} else {
			n.FavoriteAt = nil
		}
	}
	if err := db.Save(&n).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": n.withUTC()})
}
