import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n } from '@/i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { listDevices, revokeDevice, type UserDevice } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { DevicesList } from './devices-list'

const resetMock = vi.hoisted(() => vi.fn())
const redirectMock = vi.hoisted(() => vi.fn())
vi.mock('@/api/auth', () => ({ listDevices: vi.fn(), revokeDevice: vi.fn() }))
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: Object.assign(
    (selector: (state: { auth: { reset: typeof resetMock } }) => unknown) =>
      selector({ auth: { reset: resetMock } }),
    { setState: vi.fn() }
  ),
}))
vi.mock('@/lib/redirect', () => ({ redirectToSignIn: redirectMock }))

const listDevicesMock = vi.mocked(listDevices)
const revokeDeviceMock = vi.mocked(revokeDevice)

/** 每个用例独立的 QueryClient，避免缓存串扰。 */
function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

const devices: UserDevice[] = [
  {
    id: 2,
    ip: '10.0.0.2',
    userAgent: 'device-b',
    loginAt: '2026-12-31T08:00:00Z',
    lastSeen: '2026-12-31T09:00:00Z',
    current: true,
  },
  {
    id: 1,
    ip: '10.0.0.1',
    userAgent: 'device-a',
    loginAt: '2026-12-30T08:00:00Z',
    lastSeen: '2026-12-31T08:30:00Z',
    current: false,
  },
]

describe('DevicesList', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('zh')
    useAuthStore.setState((state) => ({ auth: { ...state.auth } }))
    listDevicesMock.mockResolvedValue(devices)
  })

  it('lists login devices with current badge and revokes other devices', async () => {
    const screen = await render(<DevicesList />, { wrapper })
    await expect.element(screen.getByText('当前设备')).toBeInTheDocument()
    await expect.element(screen.getByText('10.0.0.1')).toBeInTheDocument()

    // 踢下线非当前设备（device-a, id=1）：刷新列表，不跳转登录页。
    revokeDeviceMock.mockResolvedValue(undefined)
    await userEvent.click(
      screen.getByRole('row', { name: /device-a/ }).getByRole('button')
    )
    await page.getByRole('button', { name: '踢下线' }).click()
    await vi.waitFor(() => expect(revokeDeviceMock).toHaveBeenCalledWith(1))
    expect(resetMock).not.toHaveBeenCalled()
    expect(redirectMock).not.toHaveBeenCalled()
    listDevicesMock.mockResolvedValue([devices[0]!])
    await expect.element(screen.getByText('当前设备')).toBeInTheDocument()
  })

  it('signs out locally when the current device is revoked', async () => {
    const screen = await render(<DevicesList />, { wrapper })
    revokeDeviceMock.mockResolvedValue(undefined)
    await userEvent.click(
      screen.getByRole('row', { name: /device-b/ }).getByRole('button')
    )
    await page.getByRole('button', { name: '踢下线' }).click()
    await vi.waitFor(() => expect(revokeDeviceMock).toHaveBeenCalledWith(2))
    expect(resetMock).toHaveBeenCalled()
    expect(redirectMock).toHaveBeenCalled()
  })
})
