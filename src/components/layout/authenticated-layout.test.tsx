import { AxiosError } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { AuthenticatedLayout } from './authenticated-layout'

const getMeMock = vi.fn()
const resetMock = vi.fn()
const navigateMock = vi.fn()
const toastErrorMock = vi.fn()

let authState = {
  user: null,
  accessToken: '',
  setUser: vi.fn(),
  reset: resetMock,
}

vi.mock('@/api/auth', () => ({
  getMe: () => getMeMock(),
}))

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({ auth: authState }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useLocation: () => ({ pathname: '/', searchStr: '' }),
  Outlet: () => null,
  Link: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}))

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}))

function networkError() {
  return new AxiosError('Network Error', 'ERR_NETWORK')
}

function httpError(status: number, message?: string) {
  return new AxiosError('Request failed', undefined, undefined, undefined, {
    status,
    data: message ? { error: message } : undefined,
  } as never)
}

describe('AuthenticatedLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState = {
      user: null,
      accessToken: 'valid-token',
      setUser: vi.fn(),
      reset: resetMock,
    }
  })

  it('keeps the session when the backend is down (network error)', async () => {
    getMeMock.mockRejectedValue(networkError())

    render(<AuthenticatedLayout />)

    await vi.waitFor(() => expect(getMeMock).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(toastErrorMock).toHaveBeenCalled())
    expect(resetMock).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('keeps the session on other backend errors (e.g. 500)', async () => {
    getMeMock.mockRejectedValue(httpError(500))

    render(<AuthenticatedLayout />)

    await vi.waitFor(() => expect(getMeMock).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(toastErrorMock).toHaveBeenCalled())
    expect(resetMock).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('signs out when the backend rejects the token with 401', async () => {
    getMeMock.mockRejectedValue(httpError(401, 'invalid token'))

    render(<AuthenticatedLayout />)

    await vi.waitFor(() => expect(getMeMock).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(resetMock).toHaveBeenCalled())
    expect(navigateMock).toHaveBeenCalledWith({ to: '/sign-in', replace: true })
  })
})
