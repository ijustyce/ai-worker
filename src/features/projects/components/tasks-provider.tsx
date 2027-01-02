import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createAgentProject,
  deleteAgentProject,
  listAgentProjects,
  listAgentTasks,
  moveAgentTask,
  updateAgentTask,
} from '@/api/agent'
import { getCurrentWorkspace } from '@/api/workspaces'
import useDialogState from '@/hooks/use-dialog-state'
import { type Task, taskSchema } from '../data/schema'
import { isReservedId } from './task-tag-select'

/** 任务列表查询键前缀；实际键含当前工作区 ID，切换工作区即自动重新拉取。
 * 注意：必须与待办页（features/tasks）的查询键区分开——两页结构不同
 * （项目页任务无 dueDate），若共用同一键会在客户端切换路由时互相污染缓存。 */
export const tasksQueryKey = ['agent-tasks'] as const

/** 所属项目选项：label 为展示名，value 为项目 ID（"system" 表示系统项），path 为完整路径（悬停提示）。 */
export type ProjectOption = {
  label: string
  value: string
  path?: string
}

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
  /** 将任务在列表中上移/下移一位（后端持久化排序）。 */
  moveTask: (id: number, direction: 'up' | 'down') => void
  /** 所属项目选项（由后端 agent project 接口提供，含系统预留项目）。 */
  projects: ProjectOption[]
  /** 新增用户项目（后端持久化）。 */
  addProject: (name: string, path: string) => void
  /** 删除用户项目（id >= 100 的用户项目才可删除）。 */
  deleteProject: (id: number) => void
  /** 调整用户项目顺序（系统预留项目固定在最前，不可参与排序）。 */
  reorderProjects: (from: number, to: number) => void
}

const TasksContext = React.createContext<TasksContextType | null>(null)

/** 从 localStorage 读取项目顺序；key 变化时（如切换工作区）自动重新加载。 */
function useWorkspaceOrder(key: string): [number[], (ids: number[]) => void] {
  const [state, setState] = useState<{ key: string; ids: number[] }>({
    key: '',
    ids: [],
  })
  // key 变化时在渲染期间同步外部存储（React 会以新状态立即重渲染）
  if (state.key !== key) {
    let ids: number[] = []
    try {
      const raw = localStorage.getItem(key)
      if (raw) ids = JSON.parse(raw) as number[]
    } catch {
      ids = []
    }
    setState({ key, ids })
  }
  return [
    state.ids,
    (ids) => {
      localStorage.setItem(key, JSON.stringify(ids))
      setState({ key, ids })
    },
  ]
}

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
      const list = await listAgentTasks()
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
      updateAgentTask(id, {
        projectId: updates.projectId ?? undefined,
        title: updates.title,
        status: updates.status,
      }),
    onSuccess: invalidate,
  })

  const updateTask = (id: number, updates: Partial<Task>) =>
    updateMutation.mutate({ id, updates })

  const archiveTask = (id: number) => updateTask(id, { status: 'archived' })

  const moveMutation = useMutation({
    mutationFn: ({ id, direction }: { id: number; direction: 'up' | 'down' }) =>
      moveAgentTask(id, direction),
    onSuccess: invalidate,
  })

  const moveTask = (id: number, direction: 'up' | 'down') =>
    moveMutation.mutate({ id, direction })

  // 所属项目：由后端 agent project 接口返回（含系统预留项目），按接口顺序展示。
  const { data: createdProjects = [] } = useQuery({
    queryKey: [...tasksQueryKey, 'agent-projects', workspaceId],
    queryFn: listAgentProjects,
    enabled: workspaceId !== undefined,
  })

  const addProject = (name: string, path: string) => {
    createAgentProject({ name, path })
      .then(() =>
        queryClient.invalidateQueries({
          queryKey: [...tasksQueryKey, 'agent-projects'],
        })
      )
      .catch(() => {})
  }

  const deleteProject = (id: number) => {
    if (isReservedId(id)) return
    deleteAgentProject(id)
      .then(() =>
        queryClient.invalidateQueries({
          queryKey: [...tasksQueryKey, 'agent-projects'],
        })
      )
      .catch(() => {})
  }

  // 用户项目顺序：后端不提供排序接口，故按工作区在本地持久化排序结果。
  const orderKey = `projects-order-${workspaceId ?? 'none'}`
  const [projectOrder, setProjectOrder] = useWorkspaceOrder(orderKey)

  const projects: ProjectOption[] = useMemo(() => {
    const list = createdProjects.map(({ id, name, path }) => ({
      label: name,
      value: String(id),
      path,
    }))
    const reserved = list.filter((p) => isReservedId(Number(p.value)))
    const userProjects = list.filter((p) => !isReservedId(Number(p.value)))
    // 已保存的顺序优先；顺序失效的（已删除）忽略，新增的项目追加在后。
    const ordered = [...userProjects].sort((a, b) => {
      const ai = projectOrder.indexOf(Number(a.value))
      const bi = projectOrder.indexOf(Number(b.value))
      if (ai === -1 || bi === -1) return ai - bi
      return ai - bi
    })
    return [...reserved, ...ordered]
  }, [createdProjects, projectOrder])

  const reorderProjects = (from: number, to: number) => {
    const ids = projects.map((p) => Number(p.value))
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    setProjectOrder(ids)
    localStorage.setItem(orderKey, JSON.stringify(ids))
  }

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
        moveTask,
        projects,
        addProject,
        deleteProject,
        reorderProjects,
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