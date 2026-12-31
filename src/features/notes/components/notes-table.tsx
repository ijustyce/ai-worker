import { Fragment } from 'react'
import { format } from 'date-fns'
import { useTranslation } from '@/i18n'
import { ArrowUpRight, BookOpen, NotebookText, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { type Note, type NoteTab } from '../data/schema'
import { getNoteTabDate, type NoteTimeGroup } from '../lib/time-groups'

type NotesTableProps = {
  groups: NoteTimeGroup[]
  tab: NoteTab
  onOpenNote: (note: Note) => void
  onToggleFavorite: (note: Note) => void
}

export function NotesTable({
  groups,
  tab,
  onOpenNote,
  onToggleFavorite,
}: NotesTableProps) {
  const { t } = useTranslation('notes')
  const timeColumnKey =
    tab === 'viewed'
      ? 'columns.viewedAt'
      : tab === 'edited'
        ? 'columns.editedAt'
        : 'columns.favoritedAt'
  const hasNotes = groups.some((group) => group.notes.length > 0)

  return (
    <div className='overflow-hidden rounded-lg border bg-card'>
      <Table className='min-w-[720px]'>
        <TableHeader>
          <TableRow className='bg-muted/25 hover:bg-muted/25'>
            <TableHead className='w-[44%] ps-4 text-xs font-normal text-muted-foreground'>
              {t('columns.title')}
            </TableHead>
            <TableHead className='w-28 text-xs font-normal text-muted-foreground'>
              {t('columns.type')}
            </TableHead>
            <TableHead className='w-36 text-xs font-normal text-muted-foreground'>
              {t('columns.location')}
            </TableHead>
            <TableHead className='w-36 text-xs font-normal text-muted-foreground'>
              {t(timeColumnKey)}
            </TableHead>
            <TableHead className='w-24 pe-4 text-end text-xs font-normal text-muted-foreground'>
              <span className='sr-only'>{t('columns.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {hasNotes ? (
            groups.map((group) => (
              <Fragment key={group.key}>
                <TableRow className='bg-muted/20 hover:bg-muted/20'>
                  <TableCell
                    colSpan={5}
                    className='py-2.5 ps-4 text-xs font-medium text-muted-foreground'
                  >
                    {t(`groups.${group.key}`)}
                  </TableCell>
                </TableRow>
                {group.notes.map((note) => {
                  const date = getNoteTabDate(note, tab)

                  return (
                    <TableRow key={note.id} className='group/note'>
                      <TableCell className='ps-4'>
                        <button
                          type='button'
                          onClick={() => onOpenNote(note)}
                          className='flex max-w-full items-center gap-2.5 text-start'
                          title={note.excerpt}
                        >
                          <NotebookText className='size-4 shrink-0 text-blue-500 dark:text-slate-500' />
                          <span className='truncate font-medium group-hover/note:underline'>
                            {note.title}
                          </span>
                        </button>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {t(`filters.types.${note.type}`)}
                      </TableCell>
                      <TableCell>
                        <span className='inline-flex items-center gap-1.5 text-blue-600 dark:text-slate-600'>
                          <BookOpen className='size-3.5' />
                          {t(`locations.${note.location}`)}
                        </span>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {date ? (
                          <span
                            title={format(date, 'yyyy-MM-dd HH:mm')}
                            suppressHydrationWarning
                          >
                            {format(date, 'yyyy/MM/dd')}
                          </span>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                      <TableCell className='pe-3'>
                        <div className='flex items-center justify-end gap-0.5'>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            className={cn(
                              'size-8 text-muted-foreground hover:text-amber-500',
                              note.favorited && 'text-amber-500'
                            )}
                            aria-label={
                              note.favorited
                                ? t('actions.unfavorite')
                                : t('actions.favorite')
                            }
                            title={
                              note.favorited
                                ? t('actions.unfavorite')
                                : t('actions.favorite')
                            }
                            onClick={() => onToggleFavorite(note)}
                          >
                            <Star
                              className={cn(
                                'size-4',
                                note.favorited && 'fill-amber-400'
                              )}
                            />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            className='size-8 text-muted-foreground hover:text-foreground'
                            aria-label={t('actions.open')}
                            title={t('actions.open')}
                            onClick={() => onOpenNote(note)}
                          >
                            <ArrowUpRight className='size-4' />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </Fragment>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={5}
                className='h-36 text-center text-sm text-muted-foreground'
              >
                {t('empty')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
