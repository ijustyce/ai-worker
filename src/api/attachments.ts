import { apiClient } from './client'

/** 附件来源：目前仅支持 1-项目任务附件。 */
export const ATTACHMENT_SOURCE_PROJECT_TASK = 1

/** 附件，与后端 attachment.Attachment 对应。 */
export type AttachmentDTO = {
  id: number
  source: number
  /** 自动生成的相对文件名，格式 yyyyMM/xxx.扩展名。 */
  filename: string
  /** 图片缩略图的相对文件名（yyyyMM/xxx.thumb.jpg），非图片为空字符串。 */
  thumbnailFilename: string
  type: string
  refId: number
  deleted: boolean
  createdAt: string
  updatedAt: string
}

type DataResponse<T> = { data: T }

type ListAttachmentParams = {
  /** 附件来源，如 1-项目任务附件。 */
  source?: number
  /** 所属任务或其他信息的 ID。 */
  refId?: number
  /** 页码（从 1 开始），缺省不分页返回全部。 */
  page?: number
  /** 每页条数，最大 100。 */
  pageSize?: number
  /** 是否包含已软删除的附件。 */
  includeDeleted?: boolean
}

/** 分页列表响应。 */
type ListAttachmentsResult = {
  data: AttachmentDTO[]
  total: number
  page: number
  pageSize: number
}

/** 列出当前用户当前工作区下的附件；支持分页与包含已删除附件。 */
export async function listAttachments(
  params?: ListAttachmentParams
): Promise<ListAttachmentsResult> {
  const { data } = await apiClient.get<
    { data: AttachmentDTO[] } & Partial<ListAttachmentsResult>
  >('/attachment/attachments', { params })
  return {
    data: data.data,
    total: data.total ?? data.data.length,
    page: data.page ?? params?.page ?? 1,
    pageSize: data.pageSize ?? params?.pageSize ?? data.data.length,
  }
}

/** 上传附件；文件类型由后端根据文件名解析，refId 关联任务等信息（可缺省）。 */
export async function uploadAttachment(
  file: File,
  refId?: number
): Promise<AttachmentDTO> {
  const form = new FormData()
  form.append('file', file)
  if (refId !== undefined) {
    form.append('refId', String(refId))
  }
  const { data } = await apiClient.post<DataResponse<AttachmentDTO>>(
    '/attachment/attachments',
    form
  )
  return data.data
}

/** 残留扫描：标记关联任务已不存在的附件为已删除；返回扫描与标记数量。 */
export async function scanOrphanAttachments(): Promise<{
  scanned: number
  marked: number
}> {
  const { data } = await apiClient.post<{
    data: { scanned: number; marked: number }
  }>('/attachment/attachments/scan-orphans')
  return data.data
}

/** 残留删除：将已标记的附件从数据表与本地磁盘彻底移除。 */
export async function purgeOrphanAttachments(): Promise<{ purged: number }> {
  const { data } = await apiClient.delete<{ data: { purged: number } }>(
    '/attachment/attachments/orphans'
  )
  return data.data
}
export async function deleteAttachment(id: number): Promise<{ id: number }> {
  const { data } = await apiClient.delete<DataResponse<{ id: number }>>(
    `/attachment/attachments/${id}`
  )
  return data.data
}

/** 下载附件：以二进制流返回文件内容，由调用方触发浏览器保存。 */
export async function downloadAttachment(id: number, filename: string) {
  const response = await apiClient.get<Blob>(
    `/attachment/attachments/${id}/download`,
    { responseType: 'blob' }
  )
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/** 获取附件缩略图，返回可用于 <img> 的 blob URL；无缩略图时返回 null。 */
export async function fetchAttachmentThumbnail(
  id: number
): Promise<string | null> {
  try {
    const response = await apiClient.get<Blob>(
      `/attachment/attachments/${id}/thumbnail`,
      { params: { includeDeleted: true }, responseType: 'blob' }
    )
    return URL.createObjectURL(response.data)
  } catch {
    return null
  }
}
