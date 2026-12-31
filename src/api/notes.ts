import { apiClient } from './client'

/** 笔记，与后端 note.Note 对应；favoriteAt 为收藏时间（UTC ISO 字符串），未收藏时为 null。 */
export type NoteDTO = {
  id: number
  title: string
  content: string
  favorite: boolean
  favoriteAt: string | null
  createdAt: string
  updatedAt: string
}

/** 新建笔记的可提交字段；content 为 Markdown 文本，可缺省。 */
export type NoteInput = {
  title: string
  content?: string
}

/** 部分更新笔记的可提交字段；favorite 变化时后端同步维护收藏时间。 */
export type NoteUpdate = {
  title?: string
  content?: string
  favorite?: boolean
}

type DataResponse<T> = { data: T }

/** 列出当前用户当前工作区下的全部笔记。 */
export async function listNotes(): Promise<NoteDTO[]> {
  const { data } = await apiClient.get<DataResponse<NoteDTO[]>>('/note/notes')
  return data.data
}

/** 新建笔记，返回创建后的笔记（含服务端生成的 id）。 */
export async function createNote(input: NoteInput): Promise<NoteDTO> {
  const { data } = await apiClient.post<DataResponse<NoteDTO>>(
    '/note/notes',
    input
  )
  return data.data
}

/** 部分更新笔记。 */
export async function updateNote(
  id: number,
  input: NoteUpdate
): Promise<NoteDTO> {
  const { data } = await apiClient.put<DataResponse<NoteDTO>>(
    `/note/notes/${id}`,
    input
  )
  return data.data
}
