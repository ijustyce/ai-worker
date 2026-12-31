import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { createTask, updateTask } from '@/api/tasks'
import { getCurrentWorkspace } from '@/api/workspaces'
import { type Task } from '../data/schema'
import { TasksMutateDialog } from './tasks-mutate-dialog'

vi.mock('@/api/tasks', () => ({
  listTasks: vi.fn(),
  createTask: vi.fn(() => Promise.resolve({})),
  updateTask: vi.fn(() => Promise.resolve({})),
  deleteTask: vi.fn(() => Promise.resolve({})),
}))

vi.mock('@/api/workspaces', () => ({
  getCurrentWorkspace: vi.fn(() =>
    Promise.resolve({ id: 1, name: 'workspace' })
  ),
}))

/** 每个用例独立的 QueryClient，避免缓存串扰。 */
function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

const MOCK_TASK = {
  id: 1,
  title: 'Existing task',
  status: 'in progress',
  priority: 'medium',
  dueDate: new Date('2026-12-24T09:00:00'),
} as const satisfies Task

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
    const prioritySelect = getByRole('combobox', { name: /Priority/i })

    await expect.element(title).toBeInTheDocument()
    await expect.element(desc).toBeInTheDocument()
    await expect.element(statusSelect).toHaveTextContent(/待排期/)
    await expect.element(prioritySelect).toHaveTextContent(/Low/)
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
    const prioritySelect = getByRole('combobox', { name: /Priority/i })

    await expect.element(title).toBeInTheDocument()
    await expect.element(desc).toBeInTheDocument()
    await expect.element(titleInput).toHaveValue(MOCK_TASK.title)
    await expect.element(statusSelect).toHaveTextContent(/处理中/)
    await expect.element(prioritySelect).toHaveTextContent(/Medium/)
  })

  it('shows validation messages when submitting an empty form', async () => {
    const { getByRole, getByText } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} />,
      { wrapper }
    )

    const saveButton = getByRole('button', { name: /Save changes/i })
    await userEvent.click(saveButton)

    await expect.element(getByText(/Title is required.$/i)).toBeInTheDocument()
    await expect
      .element(getByText(/Due date is required.$/i))
      .toBeInTheDocument()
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

  it('marks the task as scheduled when a due date is selected', async () => {
    const { getByRole } = await render(
      <TasksMutateDialog open onOpenChange={vi.fn()} />,
      { wrapper }
    )

    const statusSelect = getByRole('combobox', { name: /Status/i })
    await expect.element(statusSelect).toHaveTextContent(/待排期/)

    const dueDateButton = getByRole('button', { name: /Pick a date/i })
    await userEvent.click(dueDateButton)
    await userEvent.click(getByRole('gridcell', { name: '15' }))
    await userEvent.keyboard('{Escape}')

    await expect
      .element(getByRole('button', { name: /2026-12-15/ }))
      .toBeInTheDocument()
    await expect.element(statusSelect).toHaveTextContent(/已排期/)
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
    await userEvent.click(getByRole('option', { name: /处理中/ }))

    const prioritySelect = getByRole('combobox', { name: /Priority/i })
    await userEvent.click(prioritySelect)
    await userEvent.click(getByRole('option', { name: /^High$/i }))

    // Pick a due date from the date picker, then dismiss the popover.
    const dueDateButton = getByRole('button', { name: /Pick a date/i })
    await userEvent.click(dueDateButton)
    await userEvent.click(getByRole('gridcell', { name: '15' }))
    await userEvent.keyboard('{Escape}')

    await expect
      .element(getByRole('button', { name: /2026-12-15/ }))
      .toBeInTheDocument()
    await expect.element(statusSelect).toHaveTextContent(/已排期/)

    const saveButton = getByRole('button', { name: /Save changes/i })
    await userEvent.click(saveButton)

    await vi.waitFor(() => {
      expect(createTask).toHaveBeenCalledOnce()
    })
    expect(createTask).toHaveBeenCalledWith({
      title: 'New task title',
      status: 'scheduled',
      priority: 'high',
      dueDate: expect.any(String),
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
      expect(updateTask).toHaveBeenCalledOnce()
    })
    expect(updateTask).toHaveBeenCalledWith(MOCK_TASK.id, {
      title: MOCK_TASK.title,
      status: MOCK_TASK.status,
      priority: MOCK_TASK.priority,
      dueDate: expect.any(String),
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
    await userEvent.click(getByRole('option', { name: /处理中/ }))
    await expect.element(statusSelect).toHaveTextContent(/处理中/)

    const prioritySelect = getByRole('combobox', { name: /Priority/i })
    await userEvent.click(prioritySelect)
    await userEvent.click(getByRole('option', { name: /^High$/i }))
    await expect.element(prioritySelect).toHaveTextContent(/High/)

    const closeButtons = getByRole('dialog')
      .getByRole('button', {
        name: /Close/i,
      })
      .all()
    await userEvent.click(closeButtons[0])

    const reopenButton = getByRole('button', { name: /Reopen/i })
    await userEvent.click(reopenButton)

    await expect.element(titleInput).toHaveValue('')
    await expect.element(statusSelect).toHaveTextContent(/待排期/)
    await expect.element(prioritySelect).toHaveTextContent(/Low/)
  })
})
