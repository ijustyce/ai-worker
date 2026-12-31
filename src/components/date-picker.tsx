import { format } from 'date-fns'
import { useTranslation } from '@/i18n'
import { Calendar as CalendarIcon } from 'lucide-react'
import { enUS, zhCN } from 'react-day-picker/locale'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

type DatePickerProps = {
  selected: Date | undefined
  onSelect: (date: Date | undefined) => void
  placeholder?: string
  className?: string
  /** 是否禁用未来日期（如生日）；默认允许选择未来（如任务截止日）。 */
  disableFuture?: boolean
}

export function DatePicker({
  selected,
  onSelect,
  placeholder,
  className,
  disableFuture = false,
}: DatePickerProps) {
  const { t, i18n } = useTranslation()
  const isChinese = (i18n.resolvedLanguage ?? i18n.language)?.startsWith('zh')
  const locale = isChinese ? zhCN : enUS

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant='outline'
          data-empty={!selected}
          className={cn(
            'w-60 justify-start text-start font-normal data-[empty=true]:text-muted-foreground',
            className
          )}
        >
          {selected ? (
            format(selected, 'yyyy-MM-dd')
          ) : (
            <span>{placeholder ?? t('datePicker.placeholder')}</span>
          )}
          <CalendarIcon className='ms-auto h-4 w-4 opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-auto p-0'>
        <Calendar
          mode='single'
          locale={locale}
          captionLayout='dropdown'
          selected={selected}
          onSelect={onSelect}
          disabled={(date: Date) =>
            (disableFuture && date > new Date()) ||
            date < new Date('1900-01-01')
          }
        />
      </PopoverContent>
    </Popover>
  )
}
