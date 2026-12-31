import axios from 'axios'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { redirectToSignIn } from '@/lib/redirect'
import type { Session } from './auth'

/** Axios 实例，baseURL 为 /api；开发环境由 Vite 代理到 Go 后端。 */
export const apiClient = axios.create({ baseURL: '/api' })

/** 刷新令牌失效（后端返回 401）时抛出的错误标识。 */
export const INVALID_REFRESH = 'invalid-refresh-token'

// 并发请求共享同一次刷新，避免重复刷新。
let refreshPromise: Promise<void> | null = null

/** access 令牌是否已过期（无过期时间视为已过期）。 */
function isAccessTokenExpired(): boolean {
  const { accessToken, accessExpiresAt } = useAuthStore.getState().auth
  if (!accessToken) return false
  return Date.now() >= accessExpiresAt * 1000
}

/**
 * 使用 refresh 令牌换发新的 access + refresh 令牌。
 * 后端返回 401（refresh 令牌无效）时清除会话并跳转登录页；
 * 超时、网络故障等其他错误仅弹窗提示，不退出登录。
 */
export async function refreshSession(): Promise<void> {
  const auth = useAuthStore.getState().auth
  if (!auth.refreshToken) {
    auth.reset()
    redirectToSignIn()
    return
  }
  try {
    const { data } = await axios.post<{ data: Session }>(
      '/api/user/refresh',
      undefined,
      {
        headers: { Authorization: `Bearer ${auth.refreshToken}` },
      }
    )
    const session = data.data
    // 保存新令牌；后续请求携带新 access 令牌即可激活并吊销旧令牌。
    useAuthStore
      .getState()
      .auth.setSession(
        session.accessToken,
        session.expiresAt,
        session.refreshToken
      )
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      useAuthStore.getState().auth.reset()
      redirectToSignIn()
      throw error
    }
    toast.error(getApiErrorMessage(error, '网络异常，请稍后重试'))
    throw error
  }
}

// 请求前：access 令牌已过期时先用 refresh 令牌刷新，再发起原请求。
apiClient.interceptors.request.use(async (config) => {
  if (isAccessTokenExpired()) {
    if (!refreshPromise) {
      refreshPromise = refreshSession().finally(() => {
        refreshPromise = null
      })
    }
    await refreshPromise
  }
  const token = useAuthStore.getState().auth.accessToken
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// 响应后：后端在 access 令牌生成超过 1 小时后随响应头下发新的
// access + refresh 令牌，前端保存后由后续请求携带新令牌完成激活与旧令牌吊销。
apiClient.interceptors.response.use((response) => {
  const newAccess = response.headers['x-access-token']
  const newRefresh = response.headers['x-refresh-token']
  const newExpiresAt = response.headers['x-access-token-expires-at']
  if (newAccess && newRefresh) {
    useAuthStore
      .getState()
      .auth.setSession(newAccess, Number(newExpiresAt ?? 0), newRefresh)
  }
  return response
})
