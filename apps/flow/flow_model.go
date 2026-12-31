package flow

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
)

// emptyGraph 是新建流程图的默认画布内容：空节点、空连线。
const emptyGraph = `{"nodes":[],"edges":[]}`

// Graph 流程图画布内容，以 JSON 文本存储（{"nodes":[...],"edges":[...]}），
// API 响应中原样序列化为 JSON 对象。
type Graph string

// MarshalJSON 将存储的 JSON 文本原样输出；空内容或非法内容回退为空画布，
// 保证响应始终是合法 JSON 对象。
func (g Graph) MarshalJSON() ([]byte, error) {
	if g == "" || !json.Valid([]byte(g)) {
		return []byte(emptyGraph), nil
	}
	return []byte(g), nil
}

// Value 实现 driver.Valuer，写入数据库时转换为 string。
func (g Graph) Value() (driver.Value, error) {
	return string(g), nil
}

// Scan 实现 sql.Scanner，从数据库读取时转换为 Graph。
func (g *Graph) Scan(src any) error {
	switch v := src.(type) {
	case nil:
		*g = ""
	case []byte:
		*g = Graph(v)
	case string:
		*g = Graph(v)
	default:
		return fmt.Errorf("flow: unsupported graph type %T", src)
	}
	return nil
}

// Flow 流程图，隶属于某个用户。Graph 存储画布的节点与边。
// CreatedAt/UpdatedAt 由 GORM 维护，JSON 序列化为 UTC 时间戳。
type Flow struct {
	ID        uint      `json:"id"`
	UserID    string    `json:"-" gorm:"type:varchar(100);not null;index"`
	Name      string    `json:"name" gorm:"type:varchar(255);not null"`
	Graph     Graph     `json:"graph" gorm:"type:text"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

var (
	dbOnce sync.Once
	db     *gorm.DB
	dbErr  error
)

// getDB 按环境变量惰性建立数据库连接，并在首次使用时迁移表结构。
func getDB() (*gorm.DB, error) {
	dbOnce.Do(func() {
		var err error
		db, err = appdb.OpenFromEnv()
		if err != nil {
			dbErr = err
			return
		}
		dbErr = db.AutoMigrate(&Flow{})
	})
	return db, dbErr
}

// validGraph 校验画布内容是否为包含 nodes/edges 数组的 JSON 对象。
func validGraph(s string) bool {
	var probe struct {
		Nodes *[]json.RawMessage `json:"nodes"`
		Edges *[]json.RawMessage `json:"edges"`
	}
	if err := json.Unmarshal([]byte(s), &probe); err != nil {
		return false
	}
	return probe.Nodes != nil && probe.Edges != nil
}

// withUTC 将所有时间字段规范为 UTC，保证 JSON 输出统一为 UTC 时间戳。
func (f Flow) withUTC() Flow {
	f.CreatedAt = f.CreatedAt.UTC()
	f.UpdatedAt = f.UpdatedAt.UTC()
	return f
}

// parseID 解析路由中的流程图 ID。
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid flow id"})
		return 0, false
	}
	return uint(id), true
}

// respondNotFound 在记录不存在时返回 404，其他错误返回 500。
func respondNotFound(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "flow not found"})
		return
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
}
