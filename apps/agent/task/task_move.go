package task

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"ai-notes/system"
)

// moveTask 将当前任务在列表中与相邻任务交换位置（上移/下移）。
// 排序以当前工作区下用户的任务列表为界；越界时不改动。
func moveTask(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Direction string `json:"direction"`
	}
	if err := c.ShouldBindJSON(&req); err != nil ||
		(req.Direction != "up" && req.Direction != "down") {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid direction"})
		return
	}

	db, err := getDB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": err.Error()})
		return
	}
	spaceID, err := currentSpaceID(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	var t Task
	if err := db.Where("id = ? AND user_id = ?", id, system.CurrentUserID(c)).First(&t).Error; err != nil {
		respondNotFound(c, err)
		return
	}

	// 取展示顺序（与列表接口一致），交换当前位置与相邻位置，并回写两条记录。
	all := []Task{}
	if err := db.Where("user_id = ? AND space_id = ?", system.CurrentUserID(c), spaceID).
		Order("sort, id").Find(&all).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	idx := -1
	for i, item := range all {
		if item.ID == id {
			idx = i
			break
		}
	}
	if idx >= 0 {
		target := idx
		switch req.Direction {
		case "up":
			target = idx - 1
		case "down":
			target = idx + 1
		}
		if target >= 0 && target < len(all) {
			all[idx], all[target] = all[target], all[idx]
			// 按交换后的位置重写排序值
			for i := range all {
				all[i].Sort = i
			}
			if err := db.Save(&all[idx]).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			if err := db.Save(&all[target]).Error; err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
		}
	}
	c.JSON(http.StatusOK, gin.H{"data": t})
}