import { useTranslation } from '@/i18n'
import { ArrowUpDown, ChevronDown } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { type NoteSource, type NoteTab, type NoteType } from '../data/schema'

type NotesToolbarProps = {
  count: number
  tab: NoteTab
  source: 'all' | NoteSource
  noteType: 'all' | NoteType
  order: 'newest' | 'oldest'
  onSourceChange: (value: 'all' | NoteSource) => void
  onNoteTypeChange: (value: 'all' | NoteType) => void
  onOrderChange: (value: 'newest' | 'oldest') => void
}

export function NotesToolbar({
  count,
  tab,
  source,
  noteType,
  order,
  onSourceChange,
  onNoteTypeChange,
  onOrderChange,
}: NotesToolbarProps) {
  const { t } = useTranslation('notes')

  return (
    <div className='flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between'>
      <p className='text-sm text-muted-foreground'>{t('loaded', { count })}</p>

      <div className='flex flex-wrap items-center gap-2'>
        <Select
          value={source}
          onValueChange={(value) => onSourceChange(value as 'all' | NoteSource)}
        >
          <SelectTrigger
            size='sm'
            aria-label={t('filters.source')}
            className='h-8 w-28 bg-background text-xs sm:text-sm'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align='end'>
            <SelectItem value='all'>{t('filters.allSources')}</SelectItem>
            <SelectItem value='personal'>
              {t('filters.sources.personal')}
            </SelectItem>
            <SelectItem value='team'>{t('filters.sources.team')}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={noteType}
          onValueChange={(value) => onNoteTypeChange(value as 'all' | NoteType)}
        >
          <SelectTrigger
            size='sm'
            aria-label={t('filters.type')}
            className='h-8 w-28 bg-background text-xs sm:text-sm'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align='end'>
            <SelectItem value='all'>{t('filters.allTypes')}</SelectItem>
            <SelectItem value='note'>{t('filters.types.note')}</SelectItem>
            <SelectItem value='doc'>{t('filters.types.doc')}</SelectItem>
            <SelectItem value='checklist'>
              {t('filters.types.checklist')}
            </SelectItem>
          </SelectContent>
        </Select>

        <div className='inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs text-muted-foreground shadow-xs sm:text-sm dark:bg-input/30'>
          <ArrowUpDown className='size-3.5' />
          <span>{t(`filters.timeLabels.${tab}`)}</span>
          <ChevronDown className='size-3.5 opacity-50' />
        </div>

        <Select
          value={order}
          onValueChange={(value) => onOrderChange(value as 'newest' | 'oldest')}
        >
          <SelectTrigger
            size='sm'
            aria-label={t('filters.sortOrder')}
            className='h-8 w-28 bg-background text-xs sm:text-sm'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align='end'>
            <SelectItem value='newest'>{t('filters.newest')}</SelectItem>
            <SelectItem value='oldest'>{t('filters.oldest')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
