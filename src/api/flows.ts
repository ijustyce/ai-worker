import { apiClient } from './client'

/** 流程图画布内容：节点与边数组，具体结构由 flowchart 功能解析。 */
export type FlowGraphPayload = {
  nodes: unknown[]
  edges: unknown[]
}

/** 流程图，与后端 flow.Flow 对应。 */
export type Flow = {
  id: number
  name: string
  graph: FlowGraphPayload
  createdAt: string
  updatedAt: string
}

type DataResponse<T> = { data: T }

/** 列出当前用户的流程图，按更新时间倒序；query 为名称模糊匹配关键字。 */
export async function listFlows(query?: string): Promise<Flow[]> {
  const { data } = await apiClient.get<DataResponse<Flow[]>>('/flow/flows', {
    params: query ? { q: query } : undefined,
  })
  return data.data
}

/** 新建流程图，仅需名称；可携带初始画布内容（如自动创建的根节点），缺省为空。 */
export async function createFlow(
  name: string,
  graph?: FlowGraphPayload
): Promise<Flow> {
  const { data } = await apiClient.post<DataResponse<Flow>>('/flow/flows', {
    name,
    graph,
  })
  return data.data
}

/** 按 ID 获取单个流程图。 */
export async function getFlow(id: number): Promise<Flow> {
  const { data } = await apiClient.get<DataResponse<Flow>>(`/flow/flows/${id}`)
  return data.data
}

/** 部分更新流程图：仅更新提供的 name / graph 字段。 */
export async function updateFlow(
  id: number,
  payload: { name?: string; graph?: FlowGraphPayload }
): Promise<Flow> {
  const { data } = await apiClient.put<DataResponse<Flow>>(
    `/flow/flows/${id}`,
    payload
  )
  return data.data
}

/** 删除流程图，返回被删除的 ID。 */
export async function deleteFlow(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/flow/flows/${id}`
  )
  return data.data
}
