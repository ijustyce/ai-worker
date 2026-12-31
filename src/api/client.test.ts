import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import './client'

// 记录拦截器回调，供测试直接驱动。
type RequestInterceptor = (config: {
  headers: Record<string, string>
}) => Promise<{
  headers: Record<string, string>
}>
type ResponseInterceptor = (response: {
  headers: Record<string, string>
}) => unknown

const requestUse = vi.hoisted(() => vi.fn())
const responseUse = vi.hoisted(() => vi.fn())
const axiosPost = vi.hoisted(() => vi.fn())

interface InterceptorRefs {
  onRequest: RequestInterceptor | undefined
  onResponse: ResponseInterceptor | undefined
}
const refs = vi.hoisted<InterceptorRefs>(() => ({
  onRequest: undefined,
  onResponse: undefined,
}))

vi.mock('axios', () => {
  const axios = Object.assign(
    () => Promise.resolve({ status: 200, data: {} }),
    {
      create: () => ({
        interceptors: {
          request: {
            use: (fn: RequestInterceptor) => {
              requestUse.mockImplementation(fn)
              refs.onRequest = fn
            },
          },
          response: {
            use: (fn: ResponseInterceptor) => {
              responseUse.mockImplementation(fn)
              refs.onResponse = fn
            },
          },
        },
        post: (...args: unknown[]) => axiosPost(...args),
      }),
      post: (...args: unknown[]) => axiosPost(...args),
      isAxiosError: (e: unknown) =>
        Boolean(e && typeof e === 'object' && 'isAxiosError' in e),
    }
  )
  return { default: axios, AxiosError: class {} }
})

const toastError = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({
  toast: { error: (...args: unknown[]) => toastError(...args) },
}))

const locationReplace = vi.hoisted(() => vi.fn())

function setSession(
  accessToken: string,
  expiresAt: number,
  refreshToken: string
) {
  useAuthStore.getState().auth.setSession(accessToken, expiresAt, refreshToken)
}

describe('apiClient interceptors', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mock('@/lib/redirect', () => ({ redirectToSignIn: locationReplace }))
    useAuthStore.getState().auth.reset()
  })

  it('attaches the access token to outgoing requests', async () => {
    const future = Math.floor(Date.now() / 1000) + 3600
    setSession('valid-token', future, 'refresh-token')

    const config = await refs.onRequest!({ headers: {} })
    expect(config.headers.Authorization).toBe('Bearer valid-token')
  })

  it('refreshes with the refresh token when the access token is expired, then retries', async () => {
    axiosPost.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: 'new-access',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          refreshToken: 'new-refresh',
        },
      },
    })
    setSession('expired-token', 1, 'old-refresh')

    const config = await refs.onRequest!({ headers: {} })

    expect(axiosPost).toHaveBeenCalledTimes(1)
    expect(config.headers.Authorization).toBe('Bearer new-access')
    expect(useAuthStore.getState().auth.refreshToken).toBe('new-refresh')
  })

  it('redirects to sign-in when the backend rejects the refresh token with 401', async () => {
    axiosPost.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 401 },
    })
    setSession('expired-token', 1, 'bad-refresh')

    await expect(refs.onRequest!({ headers: {} })).rejects.toBeTruthy()
    expect(useAuthStore.getState().auth.accessToken).toBe('')
    expect(locationReplace).toHaveBeenCalled()
  })

  it('toasts and keeps the session on network errors during refresh', async () => {
    axiosPost.mockRejectedValueOnce({
      isAxiosError: true,
      message: 'Network Error',
    })
    setSession('expired-token', 1, 'old-refresh')

    await expect(refs.onRequest!({ headers: {} })).rejects.toBeTruthy()
    expect(toastError).toHaveBeenCalled()
    // 网络故障不退出登录。
    expect(useAuthStore.getState().auth.accessToken).toBe('expired-token')
    expect(locationReplace).not.toHaveBeenCalled()
  })

  it('stores rotated tokens returned in response headers', () => {
    setSession('old-access', 1, 'old-refresh')
    const response = {
      headers: {
        'x-access-token': 'rotated-access',
        'x-refresh-token': 'rotated-refresh',
        'x-access-token-expires-at': '1893456000',
      },
    }
    refs.onResponse!(response)
    expect(useAuthStore.getState().auth.accessToken).toBe('rotated-access')
    expect(useAuthStore.getState().auth.refreshToken).toBe('rotated-refresh')
  })
})
