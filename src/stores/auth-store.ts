import { create } from 'zustand'
import { getCookie, setCookie, removeCookie } from '@/lib/cookies'

/** 访问令牌在 cookie 中的键名。 */
export const ACCESS_TOKEN = 'thisisjustarandomstring'

/** 访问令牌过期时间（Unix 秒）在 cookie 中的键名。 */
export const ACCESS_EXPIRES_AT = 'access_expires_at'

/**
 * 刷新令牌存储在 localStorage 中：
 * 不会随普通请求自动发送，仅在前端显式调用刷新接口时作为 Authorization 携带。
 */
const REFRESH_TOKEN_KEY = 'refresh_token'

function getRefreshToken(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

function setRefreshToken(value: string): void {
  if (typeof window === 'undefined') return
  try {
    if (value) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, value)
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
  } catch {
    // localStorage 不可用时忽略，刷新令牌仅存于内存。
  }
}

/** 当前登录用户，与后端 user.User 对应。 */
export interface AuthUser {
  id: number
  username: string
  displayName: string
  email: string
  role: string
  language: 'zh' | 'en'
}

interface AuthState {
  auth: {
    user: AuthUser | null
    setUser: (user: AuthUser | null) => void
    accessToken: string
    /** 访问令牌过期时间（Unix 秒）。 */
    accessExpiresAt: number
    refreshToken: string
    /** 保存一组新会话令牌：access（7 天）、refresh（30 天）。 */
    setSession: (
      accessToken: string,
      accessExpiresAt: number,
      refreshToken: string
    ) => void
    reset: () => void
  }
}

export const useAuthStore = create<AuthState>()((set) => {
  const initToken = getCookie(ACCESS_TOKEN)
    ? JSON.parse(getCookie(ACCESS_TOKEN)!)
    : ''
  const initRefresh = getRefreshToken()
  // 清除旧版本遗留的 refresh token cookie，避免随请求自动发送。
  removeCookie('refresh_token')
  const initExpiresAt = Number(getCookie(ACCESS_EXPIRES_AT) ?? 0)
  return {
    auth: {
      user: null,
      setUser: (user) =>
        set((state) => ({ ...state, auth: { ...state.auth, user } })),
      accessToken: initToken,
      accessExpiresAt: initExpiresAt,
      refreshToken: initRefresh,
      setSession: (accessToken, accessExpiresAt, refreshToken) => {
        setCookie(ACCESS_TOKEN, JSON.stringify(accessToken))
        setCookie(ACCESS_EXPIRES_AT, String(accessExpiresAt))
        setRefreshToken(refreshToken)
        set((state) => ({
          ...state,
          auth: {
            ...state.auth,
            accessToken,
            accessExpiresAt,
            refreshToken,
          },
        }))
      },
      reset: () =>
        set((state) => {
          removeCookie(ACCESS_TOKEN)
          removeCookie(ACCESS_EXPIRES_AT)
          setRefreshToken('')
          return {
            ...state,
            auth: {
              ...state.auth,
              user: null,
              accessToken: '',
              accessExpiresAt: 0,
              refreshToken: '',
            },
          }
        }),
    },
  }
})
