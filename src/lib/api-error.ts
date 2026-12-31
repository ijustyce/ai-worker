import { AxiosError } from 'axios'

/**
 * 从后端错误响应中提取提示信息。
 * 后端统一以 { "error": "..." } 返回错误；无可用信息时返回兜底文案。
 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const message = (error.response?.data as { error?: unknown })?.error
    if (typeof message === 'string' && message.trim() !== '') {
      return message
    }
  }
  return fallback
}
