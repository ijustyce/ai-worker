import { apiClient } from './client'

/** 任务，与后端 task.Task 对应；dueDate 为 UTC ISO 字符串（后端要求必填）。 */
export type TaskDTO = {
  id: number
  title: string
  description?: string | null
  status: string
  priority: string
  dueDate?: string | null
  createdAt: string
  updatedAt: string
}

/** 新建/更新任务的可提交字段。 */
export type TaskInput = {
  title: string
  description?: string
  status?: string
  priority?: string
  dueDate?: string
}

type DataResponse<T> = { data: T }

/** 列出当前用户当前工作区下的全部任务。 */
export async function listTasks(): Promise<TaskDTO[]> {
  const { data } = await apiClient.get<DataResponse<TaskDTO[]>>('/task/tasks')
  return data.data
}

/** 新建任务。 */
export async function createTask(input: TaskInput): Promise<TaskDTO> {
  const { data } = await apiClient.post<DataResponse<TaskDTO>>(
    '/task/tasks',
    input
  )
  return data.data
}

/** 部分更新任务。 */
export async function updateTask(
  id: number,
  input: Partial<TaskInput>
): Promise<TaskDTO> {
  const { data } = await apiClient.put<DataResponse<TaskDTO>>(
    `/task/tasks/${id}`,
    input
  )
  return data.data
}

/** 删除任务，返回被删除的 ID。 */
export async function deleteTask(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/task/tasks/${id}`
  )
  return data.data
}