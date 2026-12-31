import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import {
  MarkdownEditorView,
  useMarkdownEditor,
} from '@gravity-ui/markdown-editor'
import '@gravity-ui/markdown-editor/styles/markdown.css'
import { Provider, ToasterProvider } from '@gravity-ui/uikit'
import '@gravity-ui/uikit/styles/styles.css'
import { toaster } from '@gravity-ui/uikit/toaster-singleton'
import { ArrowLeft, Check, Loader2, Save } from 'lucide-react'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { type Note } from '../data/schema'
import { codeBlockLanguages } from '../lib/code-block-languages'
import '../lib/editor-zh'
import { deriveTitle } from '../lib/excerpt'
import { NotesProvider, useNotes } from './notes-provider'

const AUTOSAVE_DELAY = 5000
/** 保存成功后“已保存”对勾短暂停留的时长，随后回到 idle。 */
const SAVED_HINT_MS = 1800

type SaveState = 'idle' | 'saving' | 'saved'

/** 新建笔记页（/notes/new）：首次输入内容时才创建服务端笔记。 */
export function NewNotePage() {
  return (
    <NotesProvider>
      <NoteEditor />
    </NotesProvider>
  )
}

/** 编辑已有笔记页（/notes/$noteId）：挂载后加载并展示笔记内容。 */
export function NoteEditorPage({ noteId }: { noteId: string }) {
  return (
    <NotesProvider>
      <ExistingNoteEditor noteId={noteId} />
    </NotesProvider>
  )
}

function EditorHeader({
  title,
  saveState,
  onSave,
}: {
  title: string
  saveState?: SaveState
  onSave?: () => void
}) {
  const { t } = useTranslation('notes')
  const navigate = useNavigate()

  return (
    <Header fixed>
      <Button
        type='button'
        variant='ghost'
        size='icon'
        aria-label={t('create.back')}
        onClick={() => navigate({ to: '/notes' })}
      >
        <ArrowLeft />
      </Button>
      <h1 className='me-2 text-base font-medium'>{title}</h1>
      {/* 有保存按钮时由它接管 me-auto：按钮紧跟搜索框，其余图标仍靠最右 */}
      <Search className={onSave ? '' : 'me-auto'} />
      {onSave && <SaveButton state={saveState ?? 'idle'} onSave={onSave} />}
      <ThemeSwitch />
      <ConfigDrawer />
      <ProfileDropdown />
    </Header>
  )
}

/** 头部保存按钮：手动保存与自动保存共用，状态变化带图标动画（旋转 → 对勾）。 */
function SaveButton({
  state,
  onSave,
}: {
  state: SaveState
  onSave: () => void
}) {
  const { t } = useTranslation('notes')

  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      className='ms-3 me-auto min-w-28 justify-center text-muted-foreground'
      disabled={state === 'saving'}
      onClick={onSave}
    >
      {state === 'saving' ? (
        <Loader2 aria-hidden='true' className='size-4 animate-spin' />
      ) : state === 'saved' ? (
        <Check
          aria-hidden='true'
          className='size-4 animate-in text-emerald-500 duration-200 fade-in-0 zoom-in-50'
        />
      ) : (
        <Save aria-hidden='true' className='size-4' />
      )}
      {/* key 随状态变化重挂载文字，让文案切换也有淡入 */}
      <span key={state} className='animate-in duration-150 fade-in-0'>
        {state === 'saving'
          ? t('editor.saving')
          : state === 'saved'
            ? t('editor.saved')
            : t('editor.save')}
      </span>
    </Button>
  )
}

/**
 * 打开页面时先重新拉取列表，拿到服务端最新内容后再挂载编辑器，
 * 保证初始内容来自服务端当前值（staleTime 窗口内的缓存可能是旧值）；
 * id 不存在（如已被删除）时给出提示而非空白编辑器。
 */
function ExistingNoteEditor({ noteId }: { noteId: string }) {
  const { t } = useTranslation('notes')
  const { notes, isLoading, isReady, refreshNotes } = useNotes()
  const [freshNotes, setFreshNotes] = useState<Note[] | null>(null)

  useEffect(() => {
    if (!isReady) return
    let cancelled = false
    const refresh = async () => {
      try {
        const list = await refreshNotes()
        if (!cancelled) setFreshNotes(list)
      } catch {
        // 拉取失败按空列表处理，走“笔记不存在”提示，与缓存为空时一致
        if (!cancelled) setFreshNotes([])
      }
    }
    void refresh()
    return () => {
      cancelled = true
    }
  }, [isReady, refreshNotes])

  // 初始内容只认最新一次拉取的结果；拉取完成前保持加载态，绝不先用缓存渲染。
  const note = freshNotes?.find((item) => item.id === noteId) ?? null
  // 标题则跟随列表缓存：保存后的失效重取会让标题即时更新，无需重挂编辑器。
  const liveTitle = notes.find((item) => item.id === noteId)?.title

  if (!note) {
    return (
      <>
        <EditorHeader title={t('create.title')} />
        <Main fixed className='flex flex-1 items-center justify-center p-4'>
          <p className='text-sm text-muted-foreground'>
            {/* 工作区未确定或最新列表尚未返回时不能断言笔记不存在 */}
            {freshNotes === null || isLoading || !isReady
              ? t('editor.loading')
              : t('editor.notFound')}
          </p>
        </Main>
      </>
    )
  }

  return <NoteEditor key={note.id} existing={note} liveTitle={liveTitle} />
}

function NoteEditor({
  existing,
  liveTitle,
}: {
  existing?: Note
  /** 列表缓存中的最新标题；仅用于头部展示，不影响编辑器内容。 */
  liveTitle?: string
}) {
  const { t } = useTranslation('notes')
  const { resolvedTheme } = useTheme()
  const { createNote, updateNote } = useNotes()
  // 编辑已有笔记时直接带上服务端 id，自动保存走更新分支而不会重复创建。
  const noteIdRef = useRef<number | null>(existing ? Number(existing.id) : null)
  const creatingRef = useRef(false)
  // 记录当前编辑器内容对应的“服务端已落盘”版本；内容没有实际变化时
  // 不再写回，避免挂载/离开页面的保存把旧内容覆盖到服务端。
  const savedContentRef = useRef(existing?.content ?? '')
  // 输入事件产生时就保存内容快照。卸载编辑器后仍能在兜底保存中读到最新输入，
  // 不会因 getValue() 指向已销毁/旧编辑器而把旧内容写回。
  const latestContentRef = useRef(existing?.content ?? '')
  const lastSaveAtRef = useRef<number | null>(null)
  const savingContentRef = useRef<string | null>(null)
  // 首次创建尚在途中时缓存最新内容，创建成功后补一次更新，避免丢编辑。
  const pendingRef = useRef<{ title: string; content: string } | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const [saveState, setSaveState] = useState<SaveState>('idle')

  // 初始内容仅在编辑器挂载时读取一次；之后的列表刷新不重置编辑中的内容。
  const initialMarkup = existing?.content

  const editor = useMarkdownEditor({
    md: { html: false },
    initial: { markup: initialMarkup ?? '' },
    wysiwygConfig: {
      extensionOptions: {
        codeBlock: {
          langs: codeBlockLanguages,
        },
      },
    },
  })

  const beginSaving = useCallback(() => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    setSaveState('saving')
  }, [])

  // 保存成功后短暂显示“已保存”，随后回到 idle；再次保存时重置计时。
  const markSaved = useCallback(() => {
    setSaveState('saved')
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    savedTimerRef.current = setTimeout(
      () => setSaveState('idle'),
      SAVED_HINT_MS
    )
  }, [])

  // 离开页面时清理“已保存”提示计时器。
  useEffect(
    () => () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    },
    []
  )

  /**
   * 执行一次保存：手动点击、防抖自动保存和离页兜底共用此路径。
   * force 仅用于用户主动保存及离页兜底；普通自动保存仍需满足 5s 间隔。
   */
  const saveNow = useCallback(
    async (force = false) => {
      const content = latestContentRef.current
      // 与服务端已落盘内容一致：没有实际改动，直接跳过。
      // 编辑器挂载初始化、StrictMode 效果清理、离开页面时都会触发保存，
      // 若此时不加判断地写回，缓存中的旧内容会覆盖服务端的新数据。
      if (content === savedContentRef.current) return
      // Ignore empty content so we neither create nor wipe notes with blanks.
      if (!content.trim()) return
      // 同一内容正在请求中时，离页兜底不再重复提交；不同内容仍会立即保存。
      if (savingContentRef.current === content) return

      const now = Date.now()
      if (
        !force &&
        lastSaveAtRef.current !== null &&
        now - lastSaveAtRef.current < AUTOSAVE_DELAY
      ) {
        return
      }
      lastSaveAtRef.current = now

      const title = deriveTitle(content) || t('create.untitled')

      if (noteIdRef.current) {
        savingContentRef.current = content
        beginSaving()
        try {
          const ok = await updateNote(noteIdRef.current, { title, content })
          if (ok) {
            savedContentRef.current = content
            markSaved()
          } else setSaveState('idle')
        } finally {
          if (savingContentRef.current === content) {
            savingContentRef.current = null
          }
        }
        return
      }

      // 尚无服务端 id：先记下最新内容；若首次创建已在途，由其驱动状态收尾，
      // 避免连点改动时重复建笔记。
      pendingRef.current = { title, content }
      if (creatingRef.current) return
      creatingRef.current = true
      beginSaving()
      const id = await createNote({ title, content })
      creatingRef.current = false
      if (id === null) {
        // 创建失败：保持无 id，下次改动自然重试。
        setSaveState('idle')
        return
      }
      noteIdRef.current = id
      // 创建成功即当前内容已落盘；若创建期间又有新编辑（pending 内容不同），
      // 补一次更新后以最新内容为准。
      savedContentRef.current = content
      const pending = pendingRef.current
      pendingRef.current = null
      if (pending && (pending.title !== title || pending.content !== content)) {
        const ok = await updateNote(id, pending)
        if (ok) {
          savedContentRef.current = pending.content
          markSaved()
        } else setSaveState('idle')
        return
      }
      markSaved()
    },
    [createNote, updateNote, beginSaving, markSaved, t]
  )

  // Auto-save the note (debounced) whenever its content changes.
  useEffect(() => {
    const handleChange = () => {
      latestContentRef.current = editor.getValue()
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        debounceRef.current = undefined
        void saveNow()
      }, AUTOSAVE_DELAY)
    }

    editor.on('change', handleChange)

    return () => {
      editor.off('change', handleChange)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = undefined
      // 只兜底保存尚未落盘的最新输入；已保存或无输入时绝不重复写回。
      // force 让离页保存可以打断 5s 等待，但不允许用旧快照覆盖新保存。
      void saveNow(true)
    }
  }, [editor, saveNow])

  const handleSaveClick = () => {
    // 立即落盘：取消尚未到点的防抖，直接走同一条保存路径。
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = undefined
    latestContentRef.current = editor.getValue()
    void saveNow(true)
  }

  return (
    <>
      {/* ===== Top Heading ===== */}
      <EditorHeader
        title={liveTitle ?? existing?.title ?? t('create.title')}
        saveState={saveState}
        onSave={handleSaveClick}
      />

      {/* ===== Main ===== */}
      <Main fixed className='flex flex-1 flex-col overflow-hidden p-4'>
        <div className='flex min-h-0 flex-1 flex-col rounded-lg border bg-card p-3 sm:p-4'>
          <div className='flex min-h-0 flex-1 flex-col overflow-hidden rounded-md'>
            <Provider
              theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
              lang='zh'
              fallbackLang='en'
            >
              <ToasterProvider toaster={toaster}>
                <MarkdownEditorView
                  editor={editor}
                  stickyToolbar
                  settings
                  autofocus
                />
              </ToasterProvider>
            </Provider>
          </div>
        </div>
      </Main>
    </>
  )
}
