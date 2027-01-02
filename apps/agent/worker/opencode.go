package worker

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// Worker 环境变量名。
const (
	EnvOpenCodeAddr     = "OPENCODE_ADDR"
	EnvOpenCodeModel    = "OPENCODE_MODEL"
	EnvOpenCodeVariant  = "OPENCODE_VARIANT"
	EnvOpenCodeUsername = "OPENCODE_USERNAME"
	EnvOpenCodePassword = "OPENCODE_PASSWORD"
)

// part 对应 OpenCode prompt files 中的最小结构。
type part struct {
	Type string `json:"type"`
	Text string `json:"text,omitempty"`
	URI  string `json:"uri,omitempty"`
}

// promptBody 对应 OpenCode v2 prompt 接口的请求体。
type promptBody struct {
	Text    string `json:"text"`
	Files   []part `json:"files,omitempty"`
	Model   string `json:"model,omitempty"`
	Variant string `json:"variant,omitempty"`
}

// messageInfo 对应 OpenCode 消息的元信息，用于统计 tokens 与耗时。
// OpenCode v2 消息使用 "type" 字段标识类型（assistant/user/idle）。
type messageInfo struct {
	Type  string `json:"type"`
	Time  struct {
		Created   int64 `json:"created"`
		Completed int64 `json:"completed"`
	} `json:"time"`
	Tokens struct {
		Input     int `json:"input"`
		Output    int `json:"output"`
		Reasoning int `json:"reasoning"`
	} `json:"tokens"`
	Cost float64 `json:"cost"`
}

// opencodeClient 封装对 OpenCode 服务端 REST API 的调用。
type opencodeClient struct {
	addr string
	hc   *http.Client
}

func newOpenCodeClient(addr string) *opencodeClient {
	return &opencodeClient{addr: strings.TrimRight(addr, "/"), hc: &http.Client{}}
}

// createSession 创建会话，返回会话 ID。directory 非空时作为工作目录。
func (c *opencodeClient) createSession(title, directory string) (string, error) {
	body := map[string]any{"title": title}
	if directory != "" {
		body["location"] = map[string]string{"directory": directory}
	}
	var resp struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	if err := c.doJSON(http.MethodPost, "/api/session", body, &resp); err != nil {
		return "", err
	}
	if resp.Data.ID == "" {
		return "", fmt.Errorf("opencode: empty session id")
	}
	return resp.Data.ID, nil
}

// deleteSession 删除会话（用于"系统-开启新会话"时关闭旧会话）。
func (c *opencodeClient) deleteSession(id string) error {
	return c.doRaw(http.MethodDelete, "/api/session/"+id, nil)
}

// promptAsync 发送 prompt；OpenCode v2 使用 /api/session/{id}/prompt（同步），
// 响应 200 表示消息已接受并触发 agent。directory 非空时作为查询参数。
// 模型与思考强度通过环境变量 OPENCODE_MODEL / OPENCODE_VARIANT 配置。
func (c *opencodeClient) promptAsync(sessionID string, parts []part, directory string) error {
	path := "/api/session/" + sessionID + "/prompt"
	if directory != "" {
		path += "?directory=" + url.QueryEscape(directory)
	}
	// 组装 prompt body：文本 + 文件附件 + 模型配置。
	model := os.Getenv(EnvOpenCodeModel)
	variant := os.Getenv(EnvOpenCodeVariant)
	body := promptBody{Text: "", Model: model, Variant: variant}
	for _, p := range parts {
		if p.Type == "text" {
			body.Text = p.Text
		} else if p.Type == "file" && p.URI != "" {
			body.Files = append(body.Files, p)
		}
	}
	return c.doRaw(http.MethodPost, path, body)
}

// sessionIdle 检查会话是否空闲。OpenCode 无专用状态接口，
// 以最新一条 assistant 消息带有 completed 时间作为完成信号。
// 404（会话不存在）时返回 false，让 worker 继续等待。
func (c *opencodeClient) sessionIdle(sessionID string) bool {
	var messages []messageInfo
	if err := c.doJSON(http.MethodGet, "/api/session/"+sessionID+"/message", nil, &messages); err != nil {
		return false
	}
	for i := len(messages) - 1; i >= 0; i-- {
		if messages[i].Type == "assistant" {
			return messages[i].Time.Completed > 0
		}
	}
	return false
}

// messageStats 汇总会话所有消息的 tokens 与 cost。
func (c *opencodeClient) messageStats(sessionID string) (tokens int, cost float64) {
	var messages []messageInfo
	if err := c.doJSON(http.MethodGet, "/api/session/"+sessionID+"/message", nil, &messages); err != nil {
		return 0, 0
	}
	for _, m := range messages {
		tokens += m.Tokens.Input + m.Tokens.Output + m.Tokens.Reasoning
		cost += m.Cost
	}
	return tokens, cost
}

// doJSON 发起请求并把 JSON 响应解码到 out。
func (c *opencodeClient) doJSON(method, path string, body, out any) error {
	resp, err := c.request(method, path, body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if err := checkStatus(resp); err != nil {
		return err
	}
	if out == nil {
		return nil
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

// doRaw 发起请求并丢弃响应体（2xx 即成功）。
func (c *opencodeClient) doRaw(method, path string, body any) error {
	resp, err := c.request(method, path, body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return checkStatus(resp)
}

// request 构造并发送 HTTP 请求，body 为 nil 时不发送请求体。
func (c *opencodeClient) request(method, path string, body any) (*http.Response, error) {
	var rdr io.Reader
	if body != nil {
		buf, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		rdr = bytes.NewReader(buf)
	}
	req, err := http.NewRequest(method, c.addr+path, rdr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if user := os.Getenv(EnvOpenCodeUsername); user != "" {
		req.SetBasicAuth(user, os.Getenv(EnvOpenCodePassword))
	}
	resp, err := c.hc.Do(req)
	if err != nil {
		return nil, fmt.Errorf("opencode: %s %s: %w", method, path, err)
	}
	return resp, nil
}

// checkStatus 检查响应状态码，非 2xx 时读取错误体并返回错误。
func checkStatus(resp *http.Response) error {
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return nil
	}
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
	return fmt.Errorf("opencode: status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
}

// imagePart 把本地图片文件读为 data URI；读取失败时返回错误。
func imagePart(path string) (part, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return part{}, fmt.Errorf("read image %s: %w", path, err)
	}
	mime := mimeFromExt(path)
	return part{
		Type: "file",
		URI:  "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data),
	}, nil
}

// mimeFromExt 从扩展名推断图片 MIME，未知时返回 image/png。
func mimeFromExt(path string) string {
	lower := strings.ToLower(path)
	switch {
	case strings.HasSuffix(lower, ".jpg"), strings.HasSuffix(lower, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(lower, ".png"):
		return "image/png"
	case strings.HasSuffix(lower, ".gif"):
		return "image/gif"
	case strings.HasSuffix(lower, ".webp"):
		return "image/webp"
	default:
		return "image/png"
	}
}

// nowMillis 返回当前 UTC epoch 毫秒，用于计算任务耗时。
func nowMillis() int64 { return time.Now().UnixMilli() }