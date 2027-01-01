import { useTranslation } from '@/i18n'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

type AttachmentsPaginationProps = {
  /** 当前页码（从 1 开始）。 */
  page: number
  /** 总条数。 */
  total: number
  /** 每页条数。 */
  pageSize: number
  onPageChange: (page: number) => void
}

/** 附件列表底部翻页控件。 */
export function AttachmentsPagination({
  page,
  total,
  pageSize,
  onPageChange,
}: AttachmentsPaginationProps) {
  const { t } = useTranslation('attachments')
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className='flex items-center justify-center gap-2'>
      <Button
        variant='outline'
        size='sm'
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className='size-4' />
        <span className='hidden sm:inline'>{t('pagination.prev')}</span>
      </Button>
      <span className='text-sm text-muted-foreground'>
        {t('pagination.pageInfo', {
          page,
          total: totalPages,
          count: total,
        })}
      </span>
      <Button
        variant='outline'
        size='sm'
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        <span className='hidden sm:inline'>{t('pagination.next')}</span>
        <ChevronRight className='size-4' />
      </Button>
    </div>
  )
}
