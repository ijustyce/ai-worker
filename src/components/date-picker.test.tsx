import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { DatePicker } from './date-picker'

describe('DatePicker', () => {
  beforeEach(() => {
    // 只伪造 Date，避免影响 userEvent 内部的定时器/rAF。
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10)) // 今天 = 2026-12-10（本地时区）
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows selecting future dates by default', async () => {
    const onSelect = vi.fn()
    const { getByRole } = await render(
      <DatePicker selected={undefined} onSelect={onSelect} />
    )

    await userEvent.click(getByRole('button', { name: /Pick a date/i }))
    // 12 月 20 日晚于“今天”（12 月 10 日），默认应可选。
    await userEvent.click(getByRole('gridcell', { name: /December 20th/ }))

    expect(onSelect).toHaveBeenCalledOnce()
    const picked = onSelect.mock.calls[0][0] as Date
    expect(picked.getFullYear()).toBe(2026)
    expect(picked.getMonth()).toBe(11)
    expect(picked.getDate()).toBe(20)
  })

  it('disables future dates when disableFuture is set', async () => {
    const onSelect = vi.fn()
    const { getByRole } = await render(
      <DatePicker selected={undefined} onSelect={onSelect} disableFuture />
    )

    await userEvent.click(getByRole('button', { name: /Pick a date/i }))
    // 未来日期被禁用：点击不产生选择。
    await userEvent.click(getByRole('gridcell', { name: /December 20th/ }))
    expect(onSelect).not.toHaveBeenCalled()

    // 过去的日期仍可选。
    await userEvent.click(getByRole('gridcell', { name: /December 5th/ }))
    expect(onSelect).toHaveBeenCalledOnce()
    const picked = onSelect.mock.calls[0][0] as Date
    expect(picked.getMonth()).toBe(11)
    expect(picked.getDate()).toBe(5)
  })
})
