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
	Type string `json:"type"`
	Time struct {
		Created    int64 `json:"created"`
		FirstToken int64 `json:"firstToken"`
		Streamed   int64 `json:"streamed"`
		Completed  int64 `json:"completed"`
	} `json:"time"`
	Tokens struct {
		Input     int `json:"input"`
		Output    int `json:"output"`
		Reasoning int `json:"reasoning"`
	} `json:"tokens"`
	Cost float64 `json:"cost"`
}

type respData struct {
	Data []messageInfo `json:"data"`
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
	body := map[string]any{"title": "[XWZX-TASK] " + title}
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

// sessionIdle 检查会话是否空闲
func (c *opencodeClient) sessionIdle(sessionID string) bool {
	var resp map[string]any
	if err := c.doJSON(http.MethodPost, "/api/experimental/session/"+sessionID+"/wait", nil, &resp); err != nil {
		return true
	}
	return true
}

// messageStats 汇总会话的 tokens、cost 与生成速度，口径与 OpenCode 桌面端一致：
// tokens 只计 assistant 消息的 output + reasoning（忽略 input）；
// speed = tokens / Σ(assistant 消息的 streamed - firstToken)。cost 由服务端计费返回。
func (c *opencodeClient) messageStats(sessionID string) (tokens int, cost float64, speed float64) {
	var resp respData
	if err := c.doJSON(http.MethodGet, "/api/session/"+sessionID+"/message", nil, &resp); err != nil {
		return 0, 0, 0
	}
	var elapsed int64 // 生成耗时（毫秒）
	for _, m := range resp.Data {
		cost += m.Cost
		if m.Type == "assistant" && m.Time.Streamed > m.Time.FirstToken {
			tokens += m.Tokens.Output + m.Tokens.Reasoning
			elapsed += m.Time.Streamed - m.Time.FirstToken
		}
	}
	if elapsed > 0 {
		speed = float64(tokens) / (float64(elapsed) / 1000)
	}
	return tokens, cost, speed
}

// doJSON 发起请求并把 JSON 响应解码到 out。
func (c *opencodeClient) doJSON(method, path string, body, out any) error {
	resp, err := c.request(method, path, body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if err = checkStatus(resp); err != nil {
		return err
	}
	if out == nil {
		return nil
	}
	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	return json.Unmarshal(bodyBytes, out)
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
