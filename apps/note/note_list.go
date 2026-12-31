package note

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// listNotes 返回当前用户在当前工作区下的全部笔记，按 id 升序。
// 未选择工作区时返回空列表。
func listNotes(c *gin.Context) {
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
	notes := []Note{}
	if spaceID > 0 {
		if err := db.Where("user_id = ? AND space_id = ?", system.CurrentUserID(c), spaceID).
			Order("id").Find(&notes).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
	}
	out := make([]Note, 0, len(notes))
	for _, n := range notes {
		out = append(out, n.withUTC())
	}
	c.JSON(http.StatusOK, gin.H{"data": out})
}
