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
  status: string
}

type DataResponse<T> = { data: T }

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
  status?: string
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
  input: Partial<{ projectId: number; title: string; status: string }>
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