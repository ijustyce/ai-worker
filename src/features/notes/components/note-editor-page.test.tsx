import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { type NoteDTO, createNote, listNotes, updateNote } from '@/api/notes'
import { getCurrentWorkspace } from '@/api/workspaces'
import { NoteEditorPage } from './note-editor-page'

vi.mock('@/api/notes', () => ({
  listNotes: vi.fn(),
  createNote: vi.fn(),
  updateNote: vi.fn(),
}))

vi.mock('@/api/workspaces', () => ({
  getCurrentWorkspace: vi.fn(),
}))

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

// 头部装饰组件与当前测试无关，避免引入路由、搜索及布局上下文。
vi.mock('@/components/search', () => ({ Search: () => null }))
vi.mock('@/components/theme-switch', () => ({ ThemeSwitch: () => null }))
vi.mock('@/components/config-drawer', () => ({ ConfigDrawer: () => null }))
vi.mock('@/components/profile-dropdown', () => ({
  ProfileDropdown: () => null,
}))

const note = (content: string): NoteDTO => ({
  id: 42,
  title: '笔记标题',
  content,
  favorite: false,
  favoriteAt: null,
  createdAt: '2026-12-29T00:00:00Z',
  updatedAt: '2026-12-29T00:00:00Z',
})

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe('NoteEditorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCurrentWorkspace).mockResolvedValue({
      id: 1,
      name: '测试工作区',
    })
    vi.mocked(createNote).mockResolvedValue(note(''))
    vi.mocked(updateNote).mockResolvedValue(note(''))
  })

  it('uses fresh server content instead of a fresh-looking cached note', async () => {
    // 先把列表缓存写成旧值，且保持在 10s staleTime 内；打开页面必须绕过它请求服务器。
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(
      ['notes', 'list', 1],
      [
        {
          id: '42',
          title: '旧标题',
          excerpt: '2222',
          content: '2222',
          visibility: 'private',
          type: 'note',
          source: 'personal',
          location: 'workspace',
          owner: 'me',
          lastViewedAt: new Date(),
          lastEditedAt: new Date(),
          favorited: false,
          favoritedAt: null,
        },
      ]
    )
    vi.mocked(listNotes).mockResolvedValue([note('FRESH-Z')])

    const screen = await render(
      <QueryClientProvider client={queryClient}>
        <NoteEditorPage noteId='42' />
      </QueryClientProvider>
    )
    const editor = await vi.waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[contenteditable="true"]'
      )
      if (!element) throw new Error('编辑器尚未挂载')
      return element
    })

    await expect.element(editor).toHaveTextContent('FRESH-Z')
    expect(listNotes).toHaveBeenCalled()
    // 初始化和 StrictMode 清理都不能把缓存中的旧内容写回服务器。
    expect(updateNote).not.toHaveBeenCalled()

    // 返回页面时缓存仍为旧值，也必须重新拉取服务端内容且不保存旧内容。
    await screen.unmount()
    await render(
      <QueryClientProvider client={queryClient}>
        <NoteEditorPage noteId='42' />
      </QueryClientProvider>
    )
    const remountedEditor = await vi.waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[contenteditable="true"]'
      )
      if (!element) throw new Error('编辑器尚未挂载')
      return element
    })
    await expect.element(remountedEditor).toHaveTextContent('FRESH-Z')
    expect(updateNote).not.toHaveBeenCalled()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not save on mount, but saves an actual edit after the debounce', async () => {
    vi.mocked(listNotes).mockResolvedValue([note('FRESH-Z')])
    await render(<NoteEditorPage noteId='42' />, { wrapper })
    const editor = await vi.waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[contenteditable="true"]'
      )
      if (!element) throw new Error('编辑器尚未挂载')
      return element
    })

    await expect.element(editor).toHaveTextContent('FRESH-Z')
    expect(updateNote).not.toHaveBeenCalled()

    vi.useFakeTimers()
    await userEvent.click(editor)
    await userEvent.keyboard('新内容')
    // 尚未到自动保存时间，不应发出请求。
    expect(updateNote).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(updateNote).toHaveBeenCalledTimes(1)
    expect(updateNote).toHaveBeenCalledWith(42, {
      title: 'FRESH-Z新内容',
      content: 'FRESH-Z新内容',
    })
  })

  it('skips repeated edits within five seconds and saves the latest input after five seconds', async () => {
    vi.mocked(listNotes).mockResolvedValue([note('FRESH-Z')])
    await render(<NoteEditorPage noteId='42' />, { wrapper })
    const editor = await vi.waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[contenteditable="true"]'
      )
      if (!element) throw new Error('编辑器尚未挂载')
      return element
    })

    vi.useFakeTimers()
    await userEvent.click(editor)
    await userEvent.keyboard('第一次')
    await vi.advanceTimersByTimeAsync(3000)
    expect(updateNote).not.toHaveBeenCalled()

    // 距第一次输入已超过 5 秒，但距这次重复触发不足 5 秒，仍不保存。
    await userEvent.keyboard('第二次')
    await vi.advanceTimersByTimeAsync(3000)
    expect(updateNote).not.toHaveBeenCalled()

    await userEvent.keyboard('第三次')
    await vi.advanceTimersByTimeAsync(4999)
    expect(updateNote).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(updateNote).toHaveBeenCalledTimes(1)
    expect(updateNote).toHaveBeenCalledWith(42, {
      title: 'FRESH-Z第一次第二次第三次',
      content: 'FRESH-Z第一次第二次第三次',
    })
  })

  it('flushes the latest input on leave and never repeats an already saved version', async () => {
    vi.mocked(listNotes).mockResolvedValue([note('FRESH-Z')])
    const screen = await render(<NoteEditorPage noteId='42' />, { wrapper })
    const editor = await vi.waitFor(() => {
      const element = document.querySelector<HTMLElement>(
        '[contenteditable="true"]'
      )
      if (!element) throw new Error('编辑器尚未挂载')
      return element
    })

    vi.useFakeTimers()
    await userEvent.click(editor)
    await userEvent.keyboard('第一次')
    await vi.advanceTimersByTimeAsync(5000)
    await vi.waitFor(() => expect(updateNote).toHaveBeenCalledTimes(1))

    await userEvent.keyboard('第二次')
    // 离页兜底无需再等 5 秒，并且必须保存第二次输入而不是第一次的旧快照。
    await screen.unmount()
    await vi.waitFor(() => expect(updateNote).toHaveBeenCalledTimes(2))
    expect(updateNote).toHaveBeenNthCalledWith(2, 42, {
      title: 'FRESH-Z第一次第二次',
      content: 'FRESH-Z第一次第二次',
    })
  })
})
