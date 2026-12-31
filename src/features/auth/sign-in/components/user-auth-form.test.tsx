import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { UserAuthForm } from './user-auth-form'

const FORM_MESSAGES = {
  accountEmpty: 'Please enter your username or email.',
  passwordEmpty: 'Please enter your password.',
} as const

const navigate = vi.fn()
const setUserMock = vi.fn()
const setSessionMock = vi.fn()
const loginMock = vi.fn()
const toastErrorMock = vi.fn()
const toastSuccessMock = vi.fn()

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    auth: {
      setUser: setUserMock,
      setSession: setSessionMock,
    },
  }),
}))

vi.mock('@/api/auth', () => ({
  login: (...args: Parameters<typeof loginMock>) => loginMock(...args),
}))

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
    success: (...args: unknown[]) => toastSuccessMock(...args),
  },
}))

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    useNavigate: () => navigate,
    Link: ({
      children,
      to,
      className,
      ...rest
    }: {
      children?: React.ReactNode
      to: string
      className?: string
    }) => (
      <a href={to} className={className} {...rest}>
        {children}
      </a>
    ),
  }
})

describe('UserAuthForm', () => {
  describe('Rendering without redirectTo', () => {
    let screen: RenderResult
    let accountInput: Locator
    let passwordInput: Locator
    let signInButton: Locator

    beforeEach(async () => {
      vi.clearAllMocks()
      loginMock.mockResolvedValue({
        accessToken: 'token-1',
        refreshToken: 'refresh-1',
        expiresAt: 1_700_000_000,
        user: { id: 1, username: 'admin', email: 'a@b.com', role: 'admin' },
      })
      screen = await render(<UserAuthForm />)
      accountInput = screen.getByRole('textbox', {
        name: /^Username or email$/i,
      })
      passwordInput = screen.getByLabelText(/^Password$/i)
      signInButton = screen.getByRole('button', { name: /^Sign in$/i })
    })

    it('renders fields and submit button', async () => {
      await expect.element(accountInput).toBeInTheDocument()
      await expect.element(passwordInput).toBeInTheDocument()
      await expect.element(signInButton).toBeInTheDocument()
    })

    it('shows validation messages when submitting empty form', async () => {
      await userEvent.click(signInButton)

      await expect
        .element(screen.getByText(FORM_MESSAGES.accountEmpty))
        .toBeInTheDocument()
      await expect
        .element(screen.getByText(FORM_MESSAGES.passwordEmpty))
        .toBeInTheDocument()
      expect(loginMock).not.toHaveBeenCalled()
    })

    it('authenticates and navigates to default route on success', async () => {
      await userEvent.fill(accountInput, 'admin')
      await userEvent.fill(passwordInput, 'admin123')

      await userEvent.click(signInButton)

      await vi.waitFor(() =>
        expect(loginMock).toHaveBeenCalledWith('admin', 'admin123')
      )
      await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
      expect(setUserMock).toHaveBeenCalledWith({
        id: 1,
        username: 'admin',
        email: 'a@b.com',
        role: 'admin',
      })
      expect(setSessionMock).toHaveBeenCalledOnce()
      expect(setSessionMock).toHaveBeenCalledWith(
        'token-1',
        1_700_000_000,
        'refresh-1'
      )

      await vi.waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/', replace: true })
      )
      await vi.waitFor(() =>
        expect(toastSuccessMock).toHaveBeenCalledWith('Welcome back, admin!')
      )
    })

    it('shows the server error message when login fails', async () => {
      const response = {
        status: 401,
        data: { error: 'invalid account or password' },
      } as AxiosResponse
      loginMock.mockRejectedValueOnce(
        new AxiosError(
          'Request failed',
          'ERR_BAD_REQUEST',
          undefined,
          undefined,
          response
        )
      )

      await userEvent.fill(accountInput, 'admin')
      await userEvent.fill(passwordInput, 'wrong-password')
      await userEvent.click(signInButton)

      await vi.waitFor(() =>
        expect(toastErrorMock).toHaveBeenCalledWith(
          'invalid account or password'
        )
      )
      expect(setUserMock).not.toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()
    })
  })

  it('navigates to redirectTo when provided', async () => {
    vi.clearAllMocks()
    loginMock.mockResolvedValue({
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
      expiresAt: 1_700_000_000,
      user: { id: 1, username: 'admin', email: 'a@b.com', role: 'admin' },
    })

    const { getByRole, getByLabelText } = await render(
      <UserAuthForm redirectTo='/settings' />
    )

    await userEvent.fill(
      getByRole('textbox', { name: /Username or email/i }),
      'admin'
    )
    await userEvent.fill(getByLabelText('Password'), 'admin123')

    await userEvent.click(getByRole('button', { name: /Sign in/i }))

    await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
    expect(setSessionMock).toHaveBeenCalledOnce()

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/settings',
        replace: true,
      })
    )
  })
})
