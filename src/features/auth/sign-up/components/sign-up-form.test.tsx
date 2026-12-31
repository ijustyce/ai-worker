import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { type Locator, userEvent } from 'vitest/browser'
import { SignUpForm } from './sign-up-form'

const FORM_MESSAGES = {
  usernameEmpty: 'Please enter your username.',
  usernameMin: 'Username must be at least 3 characters long.',
  emailEmpty: 'Please enter your email.',
  passwordEmpty: 'Please enter your password.',
  confirmPasswordEmpty: 'Please confirm your password.',
  passwordMismatch: "Passwords don't match.",
} as const

const navigate = vi.fn()
const setUserMock = vi.fn()
const setSessionMock = vi.fn()
const registerMock = vi.fn()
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
  register: (...args: Parameters<typeof registerMock>) => registerMock(...args),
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
  }
})

describe('SignUpForm', () => {
  let screen: RenderResult
  let usernameInput: Locator
  let emailInput: Locator
  let passwordInput: Locator
  let confirmPasswordInput: Locator
  let submitButton: Locator

  beforeEach(async () => {
    vi.clearAllMocks()
    registerMock.mockResolvedValue({
      accessToken: 'token-1',
      refreshToken: 'refresh-1',
      expiresAt: 1_700_000_000,
      user: { id: 2, username: 'alice', email: 'a@b.com', role: 'user' },
    })

    screen = await render(<SignUpForm />)
    usernameInput = screen.getByRole('textbox', { name: /^Username$/i })
    emailInput = screen.getByRole('textbox', { name: /^Email$/i })
    passwordInput = screen.getByLabelText(/^Password$/i)
    confirmPasswordInput = screen.getByLabelText(/^Confirm Password$/i)
    submitButton = screen.getByRole('button', { name: /^Create Account$/i })
  })

  it('renders fields and submit button', async () => {
    await expect.element(usernameInput).toBeInTheDocument()
    await expect.element(emailInput).toBeInTheDocument()
    await expect.element(passwordInput).toBeInTheDocument()
    await expect.element(confirmPasswordInput).toBeInTheDocument()
    await expect.element(submitButton).toBeInTheDocument()
  })

  it('shows validation messages when submitting empty form', async () => {
    await userEvent.click(submitButton)

    await expect
      .element(screen.getByText(FORM_MESSAGES.usernameEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.emailEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.passwordEmpty))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText(FORM_MESSAGES.confirmPasswordEmpty))
      .toBeInTheDocument()
    expect(registerMock).not.toHaveBeenCalled()
  })

  it('shows a minimum length error for short usernames', async () => {
    await userEvent.fill(usernameInput, 'ab')
    await userEvent.click(submitButton)

    await expect
      .element(screen.getByText(FORM_MESSAGES.usernameMin))
      .toBeInTheDocument()
  })

  it('shows a mismatch error when passwords do not match', async () => {
    await userEvent.fill(usernameInput, 'alice')
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.fill(passwordInput, '12345678')
    await userEvent.fill(confirmPasswordInput, '76543218')

    await userEvent.click(submitButton)
    await expect
      .element(screen.getByText(FORM_MESSAGES.passwordMismatch))
      .toBeInTheDocument()
  })

  it('registers, signs in and navigates home on success', async () => {
    await userEvent.fill(usernameInput, 'alice')
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.fill(passwordInput, '12345678')
    await userEvent.fill(confirmPasswordInput, '12345678')

    await userEvent.click(submitButton)

    await vi.waitFor(() =>
      expect(registerMock).toHaveBeenCalledWith('alice', 'a@b.com', '12345678')
    )
    await vi.waitFor(() => expect(setUserMock).toHaveBeenCalledOnce())
    expect(setSessionMock).toHaveBeenCalledWith(
      'token-1',
      1_700_000_000,
      'refresh-1'
    )
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/', replace: true })
    )
    await vi.waitFor(() =>
      expect(toastSuccessMock).toHaveBeenCalledWith(
        'Welcome, alice! Your account has been created.'
      )
    )
  })

  it('shows the server error message when registration fails', async () => {
    const response = {
      status: 409,
      data: { error: 'username or email already exists' },
    } as AxiosResponse
    registerMock.mockRejectedValueOnce(
      new AxiosError(
        'Request failed',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        response
      )
    )

    await userEvent.fill(usernameInput, 'alice')
    await userEvent.fill(emailInput, 'a@b.com')
    await userEvent.fill(passwordInput, '12345678')
    await userEvent.fill(confirmPasswordInput, '12345678')
    await userEvent.click(submitButton)

    await vi.waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'username or email already exists'
      )
    )
    expect(setUserMock).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })
})
