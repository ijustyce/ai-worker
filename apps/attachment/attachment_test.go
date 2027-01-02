package attachment

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"

	"ai-notes/space"
	"ai-notes/system"
)

var filenamePattern = regexp.MustCompile(`^\d{6}/[0-9a-f]{16}\.(jpeg|pdf|png)$`)
var thumbPattern = regexp.MustCompile(`^\d{6}/[0-9a-f]{16}\.thumb\.jpg$`)

// pngImageBytes 返回一张 512x512 的真实 PNG，供上传测试使用。
func pngImageBytes() []byte {
	img := image.NewRGBA(image.Rect(0, 0, 512, 512))
	for y := 0; y < 512; y++ {
		for x := 0; x < 512; x++ {
			img.Set(x, y, color.RGBA{R: uint8(x / 2), G: uint8(y / 2), B: 128, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		panic(err)
	}
	return buf.Bytes()
}

// setupRouter 用临时 SQLite 文件与附件目录初始化 space、attachment 路由。
func setupRouter(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DB_DRIVER", "sqlite")
	t.Setenv("DB_DSN", filepath.Join(t.TempDir(), "attachment.db"))
	t.Setenv(EnvStorageDir, t.TempDir())
	t.Setenv("GORM_LOG_LEVEL", "silent")
	gin.SetMode(gin.TestMode)
	// 包级数据库连接为 sync.Once 缓存；每个测试重置以使用各自的临时库。
	system.ResetDBForTest()
	dbOnce = sync.Once{}
	db = nil
	dbErr = nil
	// 残留扫描依赖 agent_tasks 表（agent 包的任务表）；此处在测试库中预建。
	if db, err := getDB(); err != nil {
		t.Fatalf("open db: %v", err)
	} else if err := db.Exec(`CREATE TABLE IF NOT EXISTS agent_tasks (id INTEGER PRIMARY KEY, user_id TEXT)`).Error; err != nil {
		t.Fatalf("create agent_tasks: %v", err)
	}
	// space 包同样缓存数据库，重置后使用本测试的临时库。
	space.ResetDBForTest()
	r := gin.New()
	space.Handler(r.Group("/api/space"))
	Handler(r.Group("/api/attachment"))
	return r
}

func doJSON(t *testing.T, r *gin.Engine, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// uploadFile 以 multipart 表单上传一个文件，refID 非空时附带 refId 字段。
func uploadFile(t *testing.T, r *gin.Engine, filename, refID string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	writer := multipart.NewWriter(&buf)
	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		t.Fatalf("create form file: %v", err)
	}
	// 图片扩展名时写入真实图片字节，以便验证缩略图生成。
	var content []byte = []byte("hello")
	if thumbPattern.MatchString(filename) || strings.HasSuffix(filename, ".png") || strings.HasSuffix(filename, ".jpeg") || strings.HasSuffix(filename, ".jpg") {
		content = pngImageBytes()
	}
	if _, err := part.Write(content); err != nil {
		t.Fatalf("write file content: %v", err)
	}
	if refID != "" {
		if err := writer.WriteField("refId", refID); err != nil {
			t.Fatalf("write refId: %v", err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close writer: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/attachment/attachments", &buf)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// TestOrphanScanAndPurge 残留扫描将关联任务已删除的附件标记为软删除；
// 残留删除将其从数据表与磁盘彻底移除，目录清空后一并删除。
func TestOrphanScanAndPurge(t *testing.T) {
	r := setupRouter(t)

	// 选择工作区后上传两个附件：一个关联任务 999（不存在），一个无关联。
	doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": 1})
	w := uploadFile(t, r, "doc.png", "999")
	if w.Code != http.StatusCreated {
		t.Fatalf("upload ref: status = %d", w.Code)
	}
	var resp struct {
		Data Attachment `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	attachmentDir := filepath.Join(os.Getenv(EnvStorageDir), filepath.FromSlash(resp.Data.Filename[:len("yyyyMM")]))
	file := filepath.Join(os.Getenv(EnvStorageDir), filepath.FromSlash(resp.Data.Filename))
	if _, err := os.Stat(file); err != nil {
		t.Fatalf("uploaded file missing: %v", err)
	}
	w = uploadFile(t, r, "plain.pdf", "")
	if w.Code != http.StatusCreated {
		t.Fatalf("upload unattached: status = %d", w.Code)
	}

	// 扫描：仅关联任务不存在的附件被标记。
	w = doJSON(t, r, http.MethodPost, "/api/attachment/attachments/scan-orphans", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("scan: status = %d, body = %s", w.Code, w.Body.String())
	}
	var scan struct {
		Data struct{ Scanned, Marked int } `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &scan)
	if scan.Data.Scanned != 1 || scan.Data.Marked != 1 {
		t.Fatalf("scan: scanned=%d marked=%d, want 1/1", scan.Data.Scanned, scan.Data.Marked)
	}
	// 扫描后未删除附件只剩无关联的那一个。
	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments", nil)
	var list struct {
		Data []Attachment `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &list)
	if len(list.Data) != 1 || list.Data[0].Type != "pdf" {
		t.Fatalf("after scan: expected 1 unattached attachment, got %d", len(list.Data))
	}

	// 残留删除：数据表记录与磁盘文件均被移除。
	w = doJSON(t, r, http.MethodDelete, "/api/attachment/attachments/orphans", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("purge: status = %d, body = %s", w.Code, w.Body.String())
	}
	var purge struct {
		Data struct{ Purged int } `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &purge)
	if purge.Data.Purged != 1 {
		t.Fatalf("purge: purged = %d, want 1", purge.Data.Purged)
	}
	if _, err := os.Stat(file); !os.IsNotExist(err) {
		t.Fatalf("orphan file should be removed from disk, err = %v", err)
	}
	// 目录下已无其他附件，目录应被删除；另一未删除的 pdf 在同目录（yyyyMM），
	// 其磁盘文件仍在，故此处目录不删。上传两个同目录附件并只删一个时目录保留。
	if _, err := os.Stat(attachmentDir); err != nil {
		t.Fatalf("attachment dir should remain (unrelated attachment still there), err = %v", err)
	}

	// 再次扫描：无残留，返回 0。
	w = doJSON(t, r, http.MethodPost, "/api/attachment/attachments/scan-orphans", nil)
	_ = json.Unmarshal(w.Body.Bytes(), &scan)
	if scan.Data.Scanned != 0 || scan.Data.Marked != 0 {
		t.Fatalf("rescan: scanned=%d marked=%d, want 0/0", scan.Data.Scanned, scan.Data.Marked)
	}
}

// TestUploadAndDelete 上传附件生成缩略图并登记记录；软删除后列表与下载均不可见。
func TestUploadAndDelete(t *testing.T) {
	r := setupRouter(t)

	// 未选择工作区时上传被拒绝。
	w := uploadFile(t, r, "photo.jpeg", "")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("upload without workspace: status = %d", w.Code)
	}

	// 选择工作区后上传。
	w = doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	if w.Code != http.StatusCreated {
		t.Fatalf("create space: status = %d", w.Code)
	}
	var spaceResp struct {
		Data struct{ ID uint } `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &spaceResp)
	w = doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": spaceResp.Data.ID})
	if w.Code != http.StatusOK {
		t.Fatalf("select space: status = %d", w.Code)
	}

	// 无文件上传 → 400。
	w = doJSON(t, r, http.MethodPost, "/api/attachment/attachments", map[string]string{})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("upload without file: status = %d", w.Code)
	}

	// 上传附件，解析出的类型为 jpeg。
	w = uploadFile(t, r, "photo.jpeg", "")
	if w.Code != http.StatusCreated {
		t.Fatalf("upload: status = %d, body = %s", w.Code, w.Body.String())
	}
	var resp struct {
		Data Attachment `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if resp.Data.Type != "jpeg" {
		t.Fatalf("upload: type = %q, want jpeg", resp.Data.Type)
	}
	if !filenamePattern.MatchString(resp.Data.Filename) {
		t.Fatalf("upload: filename = %q, want yyyyMM/xxxx.jpeg", resp.Data.Filename)
	}
	if !thumbPattern.MatchString(resp.Data.ThumbnailFilename) {
		t.Fatalf("upload: thumbnailFilename = %q, want yyyyMM/xxxx.thumb.jpg", resp.Data.ThumbnailFilename)
	}
	if resp.Data.Source != SourceProjectTask || resp.Data.Deleted {
		t.Fatalf("upload: source=%d deleted=%v", resp.Data.Source, resp.Data.Deleted)
	}

	// 缩略图已落盘，且为合法 JPEG。
	storage := func() string { return os.Getenv(EnvStorageDir) }
	thumbFile := filepath.Join(storage(), filepath.FromSlash(resp.Data.ThumbnailFilename))
	if _, err := os.Stat(thumbFile); err != nil {
		t.Fatalf("thumbnail file missing: %v", err)
	}
	f, err := os.Open(thumbFile)
	if err != nil {
		t.Fatalf("open thumbnail: %v", err)
	}
	defer f.Close()
	_, err = jpeg.Decode(f)
	if err != nil {
		t.Fatalf("thumbnail is not a valid jpeg: %v", err)
	}

	// 列表返回一条。
	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments", nil)
	var list struct {
		Data []Attachment `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &list)
	if len(list.Data) != 1 {
		t.Fatalf("list: expected 1 attachment, got %d", len(list.Data))
	}

	// 软删除后列表为空，重复删除 404。
	w = doJSON(t, r, http.MethodDelete, "/api/attachment/attachments/1", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodDelete, "/api/attachment/attachments/1", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("re-delete: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 0 {
		t.Fatalf("list after delete: expected 0 attachments, got %d", len(list.Data))
	}

	// 软删除后的附件不可再下载（404）。
	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments/1/download", nil)
	if w.Code != http.StatusNotFound {
		t.Fatalf("download deleted: status = %d", w.Code)
	}

	// refId 过滤：上传关联任务 1 的附件与无关联的附件各一个，
	// 按 ?refId=1 过滤只返回前者（包级 sync.Once 共享首个测试建立的连接）。
	doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "beta"})
	doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": 2})
	if w := uploadFile(t, r, "plain.pdf", ""); w.Code != http.StatusCreated {
		t.Fatalf("upload plain: status = %d", w.Code)
	}
	if w := uploadFile(t, r, "doc.png", "1"); w.Code != http.StatusCreated {
		t.Fatalf("upload ref: status = %d", w.Code)
	}
	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments?refId=1", nil)
	if err := json.Unmarshal(w.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Data) != 1 || list.Data[0].Type != "png" {
		t.Fatalf("filter by refId: got %d attachments", len(list.Data))
	}
}

// TestPngThumbnailRegression 回归：PNG 附件必须生成缩略图，
// 且 GET /attachments/:id/thumbnail 返回 JPEG 内容（曾因未注册 PNG 解码器而 404）。
func TestPngThumbnailRegression(t *testing.T) {
	r := setupRouter(t)

	doJSON(t, r, http.MethodPost, "/api/space/workspaces", map[string]string{"name": "alpha"})
	doJSON(t, r, http.MethodPut, "/api/space/current", map[string]uint{"id": 1})

	w := uploadFile(t, r, "photo.png", "")
	if w.Code != http.StatusCreated {
		t.Fatalf("upload png: status = %d", w.Code)
	}
	var resp struct {
		Data Attachment `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if !thumbPattern.MatchString(resp.Data.ThumbnailFilename) {
		t.Fatalf("png upload: thumbnailFilename = %q, want yyyyMM/xxxx.thumb.jpg", resp.Data.ThumbnailFilename)
	}

	w = doJSON(t, r, http.MethodGet, "/api/attachment/attachments/1/thumbnail", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("thumbnail: status = %d, body = %s", w.Code, w.Body.String())
	}
	img, format, err := image.Decode(w.Body)
	if err != nil {
		t.Fatalf("decode thumbnail response: %v", err)
	}
	if format != "jpeg" {
		t.Fatalf("thumbnail format = %q, want jpeg", format)
	}
	if b := img.Bounds(); b.Dx() > ThumbnailSize || b.Dy() > ThumbnailSize {
		t.Fatalf("thumbnail bounds = %v, want <= %d", b, ThumbnailSize)
	}
}
