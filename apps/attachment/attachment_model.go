package attachment

import (
	"crypto/rand"
	"encoding/hex"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	appdb "ai-notes/gorm"
	"ai-notes/system"
)

// SourceProjectTask 附件来源：1 表示项目任务附件（当前仅支持该来源）。
const SourceProjectTask = 1

// EnvStorageDir 附件存储目录的环境变量名，未设置时使用默认值 data/attachments。
const EnvStorageDir = "ATTACHMENT_DIR"

// ThumbnailSize 缩略图最长边像素。
const ThumbnailSize = 256

// thumbnailTypes 需要生成缩略图的图片扩展名。
var thumbnailTypes = map[string]bool{
	"jpeg": true,
	"jpg":  true,
	"png":  true,
}

// Attachment 附件记录。Source 标识附件来源系统（目前仅 1-项目任务附件）；
// Filename 为自动生成的相对文件名（格式 yyyyMM/xxx.扩展名），相对系统级存储路径
// （默认 data/attachments）；ThumbnailFilename 为图片缩略图的相对文件名
// （同目录下 xxx.thumb.png，非图片或生成失败时为空）；
// Type 为上传时从文件名解析出的扩展名（如 jpeg/pdf/png）；
// SpaceID/UserID 为所属工作区与用户；RefID 为所属任务或其他信息的 ID（0 表示无）；
// Deleted 为软删除标记，所属任务删除时同步置为 true。
type Attachment struct {
	ID                uint      `json:"id"`
	Source            int       `json:"source" gorm:"not null;default:1;index"`
	Filename          string    `json:"filename" gorm:"type:varchar(500);not null"`
	ThumbnailFilename string    `json:"thumbnailFilename" gorm:"type:varchar(500)"`
	Type              string    `json:"type" gorm:"type:varchar(50);not null"`
	SpaceID           uint      `json:"-" gorm:"not null;default:0;index"`
	UserID            string    `json:"-" gorm:"type:varchar(100);not null;index"`
	RefID             uint      `json:"refId" gorm:"not null;default:0;index"`
	Deleted           bool      `json:"deleted" gorm:"not null;default:false"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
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
		dbErr = db.AutoMigrate(&Attachment{})
	})
	return db, dbErr
}

// storageDir 返回附件存储目录：环境变量 ATTACHMENT_DIR，未设置时用 data/attachments。
func storageDir() string {
	if dir := os.Getenv(EnvStorageDir); dir != "" {
		return dir
	}
	return filepath.Join("data", "attachments")
}

// fileType 从文件名解析文件类型（小写扩展名，如 jpeg/pdf/png），无扩展名时返回 "unknown"。
func fileType(filename string) string {
	ext := strings.TrimPrefix(filepath.Ext(filename), ".")
	if ext == "" {
		return "unknown"
	}
	return strings.ToLower(strings.TrimPrefix(ext, "."))
}

// thumbFilename 由原文件名生成缩略图相对文件名：yyyyMM/xxx.thumb.jpg。
func thumbFilename(filename string) string {
	dir, name := filepath.Split(strings.TrimPrefix(filename, "/"))
	base := strings.TrimSuffix(name, filepath.Ext(name))
	return dir + base + ".thumb.jpg"
}

// generateFilename 生成自动文件名：yyyyMM/时间戳随机串.扩展名（无扩展名时不带）。
func generateFilename(ext string) string {
	dir := time.Now().UTC().Format("200601")
	randHex := make([]byte, 8)
	if _, err := rand.Read(randHex); err != nil {
		// crypto/rand 实际不会失败；兜底退化为仅时间戳。
		return dir + "/" + strconv.FormatInt(time.Now().UTC().UnixNano(), 36)
	}
	name := hex.EncodeToString(randHex)
	if ext != "" {
		name += "." + ext
	}
	return dir + "/" + name
}

// saveThumbnail 读取 srcPath 处的图片，等比缩小到最长边 ThumbnailSize，
// 以 JPEG（0.8 质量）写入 dstPath。调用方已保证 srcPath 存在且可读。
func saveThumbnail(srcPath, dstPath string) error {
	f, err := os.Open(srcPath)
	if err != nil {
		return err
	}
	defer f.Close()

	img, _, err := image.Decode(f)
	if err != nil {
		return err
	}
	thumb := resizeImage(img, ThumbnailSize)

	out, err := os.Create(dstPath)
	if err != nil {
		return err
	}
	defer out.Close()
	return jpeg.Encode(out, thumb, &jpeg.Options{Quality: 80})
}

// resizeImage 将 img 等比缩小到最长边不超过 maxSize 的 image.RGBA。
func resizeImage(img image.Image, maxSize int) image.Image {
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= 0 || h <= 0 {
		return img
	}
	scale := 1.0
	if mw := float64(maxSize) / float64(w); mw < scale {
		scale = mw
	}
	if mh := float64(maxSize) / float64(h); mh < scale {
		scale = mh
	}
	if scale >= 1 {
		return img
	}

	dstW := max(1, int(float64(w)*scale))
	dstH := max(1, int(float64(h)*scale))
	dst := image.NewRGBA(image.Rect(0, 0, dstW, dstH))

	// Box filter：简单可靠，缩小结果无锯齿。
	for y := 0; y < dstH; y++ {
		for x := 0; x < dstW; x++ {
			x0 := int(float64(x) / scale)
			y0 := int(float64(y) / scale)
			x1 := min(b.Max.X, max(b.Min.X+1, int(float64(x+1)/scale)))
			y1 := min(b.Max.Y, max(b.Min.Y+1, int(float64(y+1)/scale)))

			var rSum, gSum, bSum, aSum, n uint32
			for sy := y0; sy < y1; sy++ {
				for sx := x0; sx < x1; sx++ {
					r, g, bl, a := img.At(b.Min.X+sx, b.Min.Y+sy).RGBA()
					rSum += r
					gSum += g
					bSum += bl
					aSum += a
					n++
				}
			}
			if n == 0 {
				n = 1
			}
			dst.Set(x, y, color.RGBA{
				R: uint8(rSum / n >> 8),
				G: uint8(gSum / n >> 8),
				B: uint8(bSum / n >> 8),
				A: uint8(aSum / n >> 8),
			})
		}
	}
	return dst
}

// currentSpaceID 返回请求用户当前选中的工作区 ID；未选择时为 0。
func currentSpaceID(c *gin.Context) (uint, error) {
	setting, err := system.GetSetting(system.CurrentUserID(c), system.KeyCurrentSpace)
	if err != nil {
		return 0, err
	}
	if setting == nil {
		return 0, nil
	}
	id, err := strconv.ParseUint(setting.Value, 10, 64)
	if err != nil || id == 0 {
		return 0, nil
	}
	return uint(id), nil
}

// withUTC 将时间字段规范为 UTC，保证 JSON 输出统一。
func (a Attachment) withUTC() Attachment {
	a.CreatedAt = a.CreatedAt.UTC()
	a.UpdatedAt = a.UpdatedAt.UTC()
	return a
}

// parseID 解析路由中的附件 ID。
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid attachment id"})
		return 0, false
	}
	return uint(id), true
}
