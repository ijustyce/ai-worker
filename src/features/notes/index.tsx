import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { NotesProvider, useNotes } from './components/notes-provider'
import { NotesTable } from './components/notes-table'
import { NotesToolbar } from './components/notes-toolbar'
import {
  type Note,
  type NoteSource,
  type NoteTab,
  type NoteType,
} from './data/schema'
import {
  getNotesForTab,
  groupNotesByTime,
  sortNotesForTab,
} from './lib/time-groups'

const tabTriggerClassName =
  'relative h-11 flex-none rounded-none border-0 bg-transparent px-1 text-sm font-normal text-muted-foreground shadow-none transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-foreground after:opacity-0 after:transition-opacity hover:text-foreground data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:after:opacity-100 dark:bg-transparent dark:text-muted-foreground dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:text-foreground'

function NotesLayout() {
  const { t } = useTranslation('notes')
  const navigate = useNavigate()
  const { notes, toggleFavorite } = useNotes()
  const [now] = useState(() => new Date())
  const [tab, setTab] = useState<NoteTab>('viewed')
  const [source, setSource] = useState<'all' | NoteSource>('all')
  const [noteType, setNoteType] = useState<'all' | NoteType>('all')
  const [order, setOrder] = useState<'newest' | 'oldest'>('newest')

  const visibleNotes = useMemo(() => {
    const tabNotes = getNotesForTab(notes, tab, now)
    const filtered = tabNotes.filter(
      (note) =>
        (source === 'all' || note.source === source) &&
        (noteType === 'all' || note.type === noteType)
    )
    return sortNotesForTab(filtered, tab, order)
  }, [notes, now, noteType, order, source, tab])

  const groups = useMemo(
    () => groupNotesByTime(visibleNotes, tab, now),
    [now, tab, visibleNotes]
  )

  const handleToggleFavorite = (note: Note) => {
    const willFavorite = !note.favorited
    toggleFavorite(Number(note.id), willFavorite)
    toast.success(
      t(willFavorite ? 'actions.favoritedToast' : 'actions.unfavoritedToast', {
        title: note.title,
      })
    )
  }

  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header fixed>
        <h1 className='me-2 text-base font-medium'>{t('title')}</h1>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      {/* ===== Main ===== */}
      <Main fixed className='flex flex-1 flex-col overflow-y-auto'>
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as NoteTab)}
          className='gap-0'
        >
          <div className='flex items-center justify-between gap-4 border-b'>
            <TabsList className='h-auto min-w-0 flex-1 justify-start gap-7 rounded-none bg-transparent p-0 text-muted-foreground'>
              <TabsTrigger value='viewed' className={tabTriggerClassName}>
                {t('tabs.viewed')}
              </TabsTrigger>
              <TabsTrigger value='edited' className={tabTriggerClassName}>
                {t('tabs.edited')}
              </TabsTrigger>
              <TabsTrigger value='favorites' className={tabTriggerClassName}>
                {t('tabs.favorites')}
              </TabsTrigger>
            </TabsList>
            <Button
              type='button'
              size='sm'
              className='h-8 shrink-0'
              onClick={() => navigate({ to: '/notes/new' })}
            >
              <Plus className='size-4' />
              {t('actions.create')}
            </Button>
          </div>

          <TabsContent value={tab} className='mt-0'>
            <NotesToolbar
              count={visibleNotes.length}
              tab={tab}
              source={source}
              noteType={noteType}
              order={order}
              onSourceChange={setSource}
              onNoteTypeChange={setNoteType}
              onOrderChange={setOrder}
            />
            <NotesTable
              groups={groups}
              tab={tab}
              onOpenNote={(note) =>
                navigate({ to: '/notes/$noteId', params: { noteId: note.id } })
              }
              onToggleFavorite={handleToggleFavorite}
            />
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}

export function Notes() {
  return (
    <NotesProvider>
      <NotesLayout />
    </NotesProvider>
  )
}
