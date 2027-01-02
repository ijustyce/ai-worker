import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { createAgentTask, updateAgentTask } from '@/api/agent'
import { getCurrentWorkspace } from '@/api/workspaces'
import { type Task } from '../data/schema'
import { TasksMutateDialog } from './tasks-mutate-dialog'
import { TasksProvider } from './tasks-provider'

vi.mock('@/api/workspaces', () => ({
  getCurrentWorkspace: vi.fn(() =>
    Promise.resolve({ id: 1, name: 'workspace' })
  ),
}))

vi.mock('@/api/agent', async (importOriginal) => ({
  // 拆分逻辑保持真实实现，仅 mock 网络请求函数。
  ...(await importOriginal<typeof import('@/api/agent')>()),
  listAgentProjects: vi.fn(() =>
    Promise.resolve([{ id: 1, name: 'demo-project', path: '/home/demo' }])
  ),
  createAgentProject: vi.fn(() => Promise.resolve({})),
  deleteAgentProject: vi.fn(() => Promise.resolve({})),
  listAgentTasks: vi.fn(() => Promise.resolve([])),
  createAgentTask: vi.fn(() => Promise.resolve({})),
  updateAgentTask: vi.fn(() => Promise.resolve({})),
  moveAgentTask: vi.fn(() => Promise.resolve({})),
  deleteAgentTask: vi.fn(() => Promise.resolve({})),
}))

/** 每个用例独立的 QueryClient，避免缓存串扰。 */
function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>
      <TasksProvider>{children}</TasksProvider>
    </QueryClientProvider>
  )
}

const MOCK_TASK = {
  id: 1,
  projectId: 1,
  title: 'Existing task',
  status: 'in progress',
} as const as Task

describe('TasksMutateDialog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders create title and description with default selections', async () => {
    const { getByRole, getByText } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} />,
      { wrapper }
    )

    const title = getByRole('heading', {
      level: 2,
      name: /Create Task/i,
    })
    const desc = getByText(/Add a new task/i)
    const statusSelect = getByRole('combobox', { name: /Status/i })

    await expect.element(title).toBeInTheDocument()
    await expect.element(desc).toBeInTheDocument()
    await expect.element(statusSelect).toHaveTextContent(/To do/i)
  })

  it('renders edit title, description, and prefilled fields', async () => {
    const { getByRole, getByText } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} currentRow={MOCK_TASK} />,
      { wrapper }
    )

    const title = getByRole('heading', {
      level: 2,
      name: /Update Task/i,
    })
    const desc = getByText(/Update the task/i)

    const titleInput = getByRole('textbox', { name: /Title/i })
    const statusSelect = getByRole('combobox', { name: /Status/i })

    await expect.element(title).toBeInTheDocument()
    await expect.element(desc).toBeInTheDocument()
    await expect.element(titleInput).toHaveValue(MOCK_TASK.title)
    await expect.element(statusSelect).toHaveTextContent(/In progress/i)
  })

  it('prefills the project select with the backend project', async () => {
    const { getByRole } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} currentRow={MOCK_TASK} />,
      { wrapper }
    )

    const projectSelect = getByRole('combobox', { name: /Project/i })
    await expect
      .element(projectSelect)
      .toHaveTextContent(/demo-project/)
  })

  it('shows validation messages when submitting an empty form', async () => {
    const { getByRole, getByText } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} />,
      { wrapper }
    )

    const saveButton = getByRole('button', { name: /Save changes/i })
    await userEvent.click(saveButton)

    await expect.element(getByText(/Title is required.$/i)).toBeInTheDocument()
  })

  it('disables save and shows a hint when no workspace is selected', async () => {
    vi.mocked(getCurrentWorkspace).mockResolvedValueOnce(null)
    const { getByRole, getByText } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} />,
      { wrapper }
    )

    await expect
      .element(getByText(/Select or create a workspace from the sidebar/i))
      .toBeInTheDocument()
    await expect
      .element(getByRole('button', { name: /Save changes/i }))
      .toBeDisabled()
  })

  it('submits create form and calls the create API', async () => {
    const onOpenChange = vi.fn()
    const { getByRole } = await render(
      <TasksMutateDialog open onOpenChange={onOpenChange} />,
      { wrapper }
    )

    const titleInput = getByRole('textbox', { name: /Title/i })
    await userEvent.fill(titleInput, 'New task title')

    const statusSelect = getByRole('combobox', { name: /Status/i })
    await userEvent.click(statusSelect)
    await userEvent.click(getByRole('option', { name: /In progress/i }))

    const saveButton = getByRole('button', { name: /Save changes/i })
    await userEvent.click(saveButton)

    await vi.waitFor(() => {
      expect(createAgentTask).toHaveBeenCalledOnce()
    })
    expect(createAgentTask).toHaveBeenCalledWith({
      title: 'New task title',
      description: '',
      status: 'in progress',
      projectId: 1,
      newSession: false,
    })

    await vi.waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('submits update form and calls the update API with the row id', async () => {
    const onOpenChange = vi.fn()
    const { getByRole } = await render(
      <TasksMutateDialog
        open
        onOpenChange={onOpenChange}
        currentRow={MOCK_TASK}
      />,
      { wrapper }
    )

    const saveButton = getByRole('button', { name: /Save changes/i })
    await userEvent.click(saveButton)

    await vi.waitFor(() => {
      expect(updateAgentTask).toHaveBeenCalledOnce()
    })
    expect(updateAgentTask).toHaveBeenCalledWith(MOCK_TASK.id, {
      title: MOCK_TASK.title,
      description: '',
      status: MOCK_TASK.status,
      projectId: MOCK_TASK.projectId,
      newSession: false,
    })
  })

  it('closes when Close is clicked', async () => {
    const onOpenChange = vi.fn()
    const { getByRole } = await render(
      <TasksMutateDialog open onOpenChange={onOpenChange} />,
      { wrapper }
    )

    const closeButtons = getByRole('dialog')
      .getByRole('button', {
        name: /Close/i,
      })
      .all()
    expect(closeButtons).toHaveLength(2)
    await userEvent.click(closeButtons[1])

    expect(onOpenChange).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('resets entered values when the dialog is closed and reopened', async () => {
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <>
          <button type='button' onClick={() => setOpen(true)}>
            Reopen
          </button>
          <TasksMutateDialog open={open} onOpenChange={setOpen} />
        </>
      )
    }

    const { getByRole } = await render(<Harness />, { wrapper })

    const titleInput = getByRole('textbox', { name: /Title/i })
    await userEvent.fill(titleInput, 'Draft title')
    await expect.element(titleInput).toHaveValue('Draft title')

    const statusSelect = getByRole('combobox', { name: /Status/i })
    await userEvent.click(statusSelect)
    await userEvent.click(getByRole('option', { name: /In progress/i }))
    await expect.element(statusSelect).toHaveTextContent(/In progress/i)

    const closeButtons = getByRole('dialog')
      .getByRole('button', {
        name: /Close/i,
      })
      .all()
    await userEvent.click(closeButtons[0])

    const reopenButton = getByRole('button', { name: /Reopen/i })
    await userEvent.click(reopenButton)

    await expect.element(titleInput).toHaveValue('')
    await expect.element(statusSelect).toHaveTextContent(/To do/i)
  })
})
