import { apiClient } from './client'

/** agent 项目，与后端 agent/project.Project 对应。 */
export type AgentProject = {
  id: number
  name: string
  path: string
}

/** agent 任务，与后端 agent/task.Task 对应；状态为待办/进行中/已完成/已归档。 */
export type AgentTask = {
  id: number
  projectId: number
  title: string
  /** 描述：多行输入时为首行外的内容，单行输入时为空。 */
  description: string
  status: string
  /** 是否在新会话中执行，默认为 false。 */
  newSession: boolean
  /** 花费（美元），worker 执行完成后回写。 */
  cost: number
  /** 耗时（秒），worker 执行完成后回写。 */
  takes: number
  /** token 速率（tokens/秒），worker 执行完成后回写。 */
  speed: number
  /** 总 token 占用，worker 执行完成后回写。 */
  tokens: number
}

type DataResponse<T> = { data: T }

/** 拆分用户输入为标题与描述：单行文本时描述为空，多行时首行为标题、其余为描述。 */
export function splitTitleDescription(text: string): {
  title: string
  description: string
} {
  const newlineIndex = text.indexOf('\n')
  if (newlineIndex === -1) return { title: text, description: '' }
  return {
    title: text.slice(0, newlineIndex),
    description: text.slice(newlineIndex + 1),
  }
}

/** 列出当前用户当前工作区下的全部 agent 项目。 */
export async function listAgentProjects(): Promise<AgentProject[]> {
  const { data } = await apiClient.get<DataResponse<AgentProject[]>>(
    '/agent/projects'
  )
  return data.data
}

/** 新建 agent 项目。 */
export async function createAgentProject(input: {
  name: string
  path?: string
}): Promise<AgentProject> {
  const { data } = await apiClient.post<DataResponse<AgentProject>>(
    '/agent/projects',
    input
  )
  return data.data
}

/** 部分更新 agent 项目。 */
export async function updateAgentProject(
  id: number,
  input: Partial<{ name: string; path: string }>
): Promise<AgentProject> {
  const { data } = await apiClient.put<DataResponse<AgentProject>>(
    `/agent/projects/${id}`,
    input
  )
  return data.data
}

/** 删除 agent 项目，返回被删除的 ID。 */
export async function deleteAgentProject(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/agent/projects/${id}`
  )
  return data.data
}

/** 列出当前用户当前工作区下的全部 agent 任务。 */
export async function listAgentTasks(): Promise<AgentTask[]> {
  const { data } = await apiClient.get<DataResponse<AgentTask[]>>(
    '/agent/tasks'
  )
  return data.data
}

/** 新建 agent 任务。 */
export async function createAgentTask(input: {
  projectId?: number
  title?: string
  /** 后端要求同时提交标题与描述；页面单行输入时二者相同。 */
  description?: string
  status?: string
  /** 是否在新会话中执行，缺省为 false。 */
  newSession?: boolean
}): Promise<AgentTask> {
  const { data } = await apiClient.post<DataResponse<AgentTask>>(
    '/agent/tasks',
    input
  )
  return data.data
}

/** 部分更新 agent 任务。 */
export async function updateAgentTask(
  id: number,
  input: Partial<{
    projectId: number
    title: string
    description: string
    status: string
    newSession: boolean
  }>
): Promise<AgentTask> {
  const { data } = await apiClient.put<DataResponse<AgentTask>>(
    `/agent/tasks/${id}`,
    input
  )
  return data.data
}

/** 删除 agent 任务，返回被删除的 ID。 */
export async function deleteAgentTask(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/agent/tasks/${id}`
  )
  return data.data
}

/** 将 agent 任务在列表中上移或下移一位，返回移动后的任务。 */
export async function moveAgentTask(
  id: number,
  direction: 'up' | 'down'
): Promise<AgentTask> {
  const { data } = await apiClient.post<DataResponse<AgentTask>>(
    `/agent/tasks/${id}/move`,
    { direction }
  )
  return data.data
}

/** worker 运行状态；与后端 agent/worker 的 status 接口对应。 */
export type WorkerStatus = {
  running: boolean
  pending: number
}

/** 查询 agent worker 运行状态。 */
export async function getWorkerStatus(): Promise<WorkerStatus> {
  const { data } = await apiClient.get<DataResponse<WorkerStatus>>(
    '/agent/worker/status'
  )
  return data.data
}

/** 启动 agent worker；已在运行时后端返回 409。 */
export async function startWorker(): Promise<void> {
  await apiClient.post('/agent/worker/start', {})
}

/** 停止 agent worker；force 为 true 时立即中断当前任务。 */
export async function stopWorker(force: boolean): Promise<void> {
  await apiClient.post('/agent/worker/stop', { force })
}