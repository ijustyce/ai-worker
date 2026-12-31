import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listTasks, updateTask as updateTaskApi } from '@/api/tasks'
import { getCurrentWorkspace } from '@/api/workspaces'
import useDialogState from '@/hooks/use-dialog-state'
import { type Task, taskSchema } from '../data/schema'

/** 任务列表查询键前缀；实际键含当前工作区 ID，切换工作区即自动重新拉取。 */
export const tasksQueryKey = ['tasks'] as const

type TasksDialogType = 'create' | 'update' | 'delete' | 'import'

type TasksContextType = {
  open: TasksDialogType | null
  setOpen: (str: TasksDialogType | null) => void
  currentRow: Task | null
  setCurrentRow: React.Dispatch<React.SetStateAction<Task | null>>
  tasks: Task[]
  isLoading: boolean
  updateTask: (id: number, updates: Partial<Task>) => void
  archiveTask: (id: number) => void
}

const TasksContext = React.createContext<TasksContextType | null>(null)

export function TasksProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useDialogState<TasksDialogType>(null)
  const [currentRow, setCurrentRow] = useState<Task | null>(null)

  // 与 workspace-switcher 共享 workspace-current 缓存：选择/新建/删除工作区时
  // 该查询被失效，其返回值变化带动任务键变化，任务列表随之重新拉取。
  const { data: currentWorkspace } = useQuery({
    queryKey: ['workspace-current'],
    queryFn: getCurrentWorkspace,
  })
  const workspaceId = currentWorkspace?.id

  const { data: dtos = [], isLoading } = useQuery({
    queryKey: [...tasksQueryKey, 'list', workspaceId],
    queryFn: async () => {
      const list = await listTasks()
      return list.map((dto) => taskSchema.parse(dto))
    },
    enabled: workspaceId !== undefined,
  })

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: [...tasksQueryKey, 'list', workspaceId],
    })

  const updateMutation = useMutation({
    mutationFn: ({ id, updates }: { id: number; updates: Partial<Task> }) =>
      // Task 的日期为 Date，接口需要 ISO 字符串；其余字段直接透传。
      updateTaskApi(id, {
        title: updates.title,
        status: updates.status,
        priority: updates.priority,
        dueDate: updates.dueDate?.toISOString(),
      }),
    onSuccess: invalidate,
  })

  const updateTask = (id: number, updates: Partial<Task>) =>
    updateMutation.mutate({ id, updates })

  const archiveTask = (id: number) => updateTask(id, { status: 'archived' })

  return (
    <TasksContext
      value={{
        open,
        setOpen,
        currentRow,
        setCurrentRow,
        tasks: dtos,
        isLoading,
        updateTask,
        archiveTask,
      }}
    >
      {children}
    </TasksContext>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTasks = () => {
  const tasksContext = React.useContext(TasksContext)

  if (!tasksContext) {
    throw new Error('useTasks has to be used within <TasksContext>')
  }

  return tasksContext
}