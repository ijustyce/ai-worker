import React, { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type NoteDTO,
  type NoteInput,
  type NoteUpdate,
  createNote as createNoteApi,
  listNotes,
  updateNote as updateNoteApi,
} from '@/api/notes'
import { getCurrentWorkspace } from '@/api/workspaces'
import { type Note } from '../data/schema'
import { deriveExcerpt } from '../lib/excerpt'

/** 笔记列表查询键前缀；实际键含当前工作区 ID，切换工作区即自动重新拉取。 */
const notesQueryKey = ['notes'] as const

type NotesContextType = {
  notes: Note[]
  isLoading: boolean
  /** 当前工作区是否已确定；决定笔记列表查询是否可能返回数据。 */
  isReady: boolean
  /** 新建笔记并返回服务端 id；失败时返回 null，编辑器会在下次改动时重试。 */
  createNote: (input: NoteInput) => Promise<number | null>
  /** 更新笔记；返回是否成功，供编辑器展示保存状态动画。 */
  updateNote: (id: number, updates: NoteUpdate) => Promise<boolean>
  toggleFavorite: (id: number, favorited: boolean) => void
  /** 立即重新拉取列表并返回最新值；打开编辑器时用，避免命中 staleTime 缓存读到旧内容。 */
  refreshNotes: () => Promise<Note[]>
}

const NotesContext = React.createContext<NotesContextType | null>(null)

/** 后端 DTO → 前端 Note 视图模型；visibility/type/source 等后端未维护的字段取默认值。 */
function noteFromDto(dto: NoteDTO): Note {
  const lastEditedAt = new Date(dto.updatedAt)
  return {
    id: String(dto.id),
    title: dto.title,
    excerpt: deriveExcerpt(dto.content) || dto.title,
    content: dto.content,
    visibility: 'private',
    type: 'note',
    source: 'personal',
    location: 'workspace',
    owner: 'me',
    lastViewedAt: lastEditedAt,
    lastEditedAt,
    favorited: dto.favorite,
    favoritedAt: dto.favoriteAt ? new Date(dto.favoriteAt) : null,
  }
}

export function NotesProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()

  // 与 workspace-switcher 共享 workspace-current 缓存：选择/新建/删除工作区时
  // 该查询被失效，其返回值变化带动笔记键变化，笔记列表随之重新拉取。
  const { data: currentWorkspace } = useQuery({
    queryKey: ['workspace-current'],
    queryFn: getCurrentWorkspace,
  })
  const workspaceId = currentWorkspace?.id

  const { data: notes = [], isLoading } = useQuery({
    queryKey: [...notesQueryKey, 'list', workspaceId],
    queryFn: async () => (await listNotes()).map(noteFromDto),
    enabled: workspaceId !== undefined,
  })

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: [...notesQueryKey, 'list', workspaceId],
    })

  const createMutation = useMutation({
    mutationFn: (input: NoteInput) => createNoteApi(input),
    onSuccess: invalidate,
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, updates }: { id: number; updates: NoteUpdate }) =>
      updateNoteApi(id, updates),
    onSuccess: invalidate,
  })

  // mutate/mutateAsync 引用稳定，解构后经 useCallback 包装，编辑器的自动保存
  // effect 不会随渲染重建（否则每次渲染都会触发清理逻辑提前落盘）。
  const { mutateAsync: createNoteAsync } = createMutation
  const { mutateAsync: updateNoteAsync } = updateMutation

  const createNote = useCallback(
    async (input: NoteInput): Promise<number | null> => {
      try {
        return (await createNoteAsync(input)).id
      } catch {
        return null
      }
    },
    [createNoteAsync]
  )

  const updateNote = useCallback(
    async (id: number, updates: NoteUpdate): Promise<boolean> => {
      try {
        await updateNoteAsync({ id, updates })
        return true
      } catch {
        return false
      }
    },
    [updateNoteAsync]
  )

  const toggleFavorite = useCallback(
    (id: number, favorited: boolean) => {
      void updateNote(id, { favorite: favorited })
    },
    [updateNote]
  )

  // 直接请求接口而不走 observer.refetch：后者在并发初始拉取时可能返回
  // data 为空的中间结果。拿到最新值后写回缓存，列表页与编辑器同时刷新。
  const refreshNotes = useCallback(async (): Promise<Note[]> => {
    const fresh = (await listNotes()).map(noteFromDto)
    if (workspaceId !== undefined) {
      queryClient.setQueryData([...notesQueryKey, 'list', workspaceId], fresh)
    }
    return fresh
  }, [queryClient, workspaceId])

  return (
    <NotesContext
      value={{
        notes,
        isLoading,
        isReady: currentWorkspace !== undefined,
        createNote,
        updateNote,
        toggleFavorite,
        refreshNotes,
      }}
    >
      {children}
    </NotesContext>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useNotes = () => {
  const notesContext = React.useContext(NotesContext)

  if (!notesContext) {
    throw new Error('useNotes has to be used within <NotesProvider>')
  }

  return notesContext
}
