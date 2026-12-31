import { i18n } from '@/i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { updateAccount } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { AccountForm } from './account-form'

const { setLangMock } = vi.hoisted(() => ({ setLangMock: vi.fn() }))

vi.mock('@/api/auth', () => ({ updateAccount: vi.fn() }))
vi.mock('@/context/language-provider', () => ({
  useLanguage: () => ({ setLang: setLangMock }),
}))

const updateAccountMock = vi.mocked(updateAccount)
const initialUser = {
  id: 7,
  username: 'existing',
  displayName: '旧昵称',
  email: 'existing@example.com',
  role: 'user',
  language: 'zh' as const,
}
const updatedUser = {
  ...initialUser,
  username: 'new-account',
  displayName: '新昵称',
  email: 'new@example.com',
  language: 'en' as const,
}

describe('AccountForm', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('zh')
    useAuthStore.setState((state) => ({
      auth: { ...state.auth, user: initialUser },
    }))
  })

  it('updates account, email and language with only Chinese and English options', async () => {
    updateAccountMock.mockResolvedValue({
      accessToken: 'updated-token',
      refreshToken: 'refresh-1',
      expiresAt: 1893456000,
      refreshTokenExpiresAt: 1993456000,
      user: updatedUser,
    })
    const screen = await render(<AccountForm />)

    await expect
      .element(screen.getByRole('textbox', { name: '账号' }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('textbox', { name: '账号' }))
      .toHaveValue(initialUser.username)
    await expect
      .element(screen.getByRole('textbox', { name: '邮箱' }))
      .toHaveValue(initialUser.email)
    await expect
      .element(screen.getByRole('textbox', { name: '昵称' }))
      .toHaveValue(initialUser.displayName)

    await userEvent.fill(
      screen.getByRole('textbox', { name: '账号' }),
      updatedUser.username
    )
    await userEvent.fill(
      screen.getByRole('textbox', { name: '邮箱' }),
      updatedUser.email
    )
    await userEvent.fill(
      screen.getByRole('textbox', { name: '昵称' }),
      updatedUser.displayName
    )

    await userEvent.click(screen.getByRole('combobox'))
    await expect
      .element(screen.getByRole('option', { name: '中文' }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('option', { name: '英语' }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('option', { name: '法语' }))
      .not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: '英语' }))
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: '更新账户' }))

    await vi.waitFor(() =>
      expect(updateAccountMock).toHaveBeenCalledWith(
        'new-account',
        '新昵称',
        'new@example.com',
        'en'
      )
    )
    await vi.waitFor(() => {
      expect(setLangMock).toHaveBeenCalledWith('en')
      expect(useAuthStore.getState().auth.user).toEqual(updatedUser)
      expect(useAuthStore.getState().auth.accessToken).toBe('updated-token')
    })
    await expect
      .element(screen.getByRole('button', { name: '更新账户' }))
      .toBeEnabled()
  })
})
