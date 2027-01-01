import { format } from 'date-fns'
import { useTranslation } from '@/i18n'
import {
  ATTACHMENT_SOURCE_PROJECT_TASK,
  type AttachmentDTO,
} from '@/api/attachments'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type AttachmentsDetailDialogProps = {
  attachment: AttachmentDTO | null
  onOpenChange: (open: boolean) => void
  onDownload: () => void
}

/** 附件来源显示名；当前仅 1-项目任务附件，未知来源直接显示数字。 */
function sourceLabel(source: number, t: (key: string) => string) {
  return source === ATTACHMENT_SOURCE_PROJECT_TASK ? t('source.projectTask') : `#${source}`
}

export function AttachmentsDetailDialog({
  attachment,
  onOpenChange,
  onDownload,
}: AttachmentsDetailDialogProps) {
  const { t } = useTranslation('attachments')

  return (
    <Dialog open={!!attachment} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader className='text-start'>
          <DialogTitle>{t('detail.title')}</DialogTitle>
          <DialogDescription>
            {t('detail.description', { filename: attachment?.filename ?? '' })}
          </DialogDescription>
        </DialogHeader>
        {attachment && (
          <dl className='grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm'>
            <dt className='text-muted-foreground'>{t('detail.filename')}</dt>
            <dd className='break-all'>{attachment.filename}</dd>
            <dt className='text-muted-foreground'>{t('detail.type')}</dt>
            <dd>{attachment.type}</dd>
            <dt className='text-muted-foreground'>{t('detail.source')}</dt>
            <dd>{sourceLabel(attachment.source, t)}</dd>
            <dt className='text-muted-foreground'>{t('detail.refId')}</dt>
            <dd>{attachment.refId || '-'}</dd>
            <dt className='text-muted-foreground'>{t('detail.uploadedAt')}</dt>
            <dd>
              {format(new Date(attachment.createdAt), 'yyyy-MM-dd HH:mm:ss')}
            </dd>
          </dl>
        )}
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('detail.close')}
          </Button>
          <Button onClick={onDownload}>{t('detail.download')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
