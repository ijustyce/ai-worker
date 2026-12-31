import { apiClient } from './client'

/** 工作区，与后端 space.Workspace 对应，当前属性仅有名称。 */
export type Workspace = {
  id: number
  name: string
}

type DataResponse<T> = { data: T }

/** 列出全部工作区。 */
export async function listWorkspaces(): Promise<Workspace[]> {
  const { data } = await apiClient.get<DataResponse<Workspace[]>>(
    '/space/workspaces'
  )
  return data.data
}

/** 新建工作区。 */
export async function createWorkspace(name: string): Promise<Workspace> {
  const { data } = await apiClient.post<DataResponse<Workspace>>(
    '/space/workspaces',
    { name }
  )
  return data.data
}

/** 删除工作区，返回被删除的 ID；若它是当前选中项由后端一并清除选择。 */
export async function deleteWorkspace(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/space/workspaces/${id}`
  )
  return data.data
}

/** 按给定 ID 顺序重排工作区，返回排序后的列表。 */
export async function reorderWorkspaces(ids: number[]): Promise<Workspace[]> {
  const { data } = await apiClient.put<DataResponse<Workspace[]>>(
    '/space/workspaces/order',
    { ids }
  )
  return data.data
}

/** 获取用户当前选择的工作区，未选择时为 null。 */
export async function getCurrentWorkspace(): Promise<Workspace | null> {
  const { data } = await apiClient.get<DataResponse<Workspace | null>>(
    '/space/current'
  )
  return data.data
}

/** 选择工作区，由后端记住选择。 */
export async function selectWorkspace(id: number): Promise<Workspace> {
  const { data } = await apiClient.put<DataResponse<Workspace>>(
    '/space/current',
    { id }
  )
  return data.data
}