import { useTranslation } from '@/i18n'
import { FileText, Image } from 'lucide-react'
import { type AttachmentDTO } from '@/api/attachments'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useAttachmentThumbnailUrl,
  IMAGE_TYPES,
} from './use-attachment-thumbnail-url'

type AttachmentsGridProps = {
  attachments: AttachmentDTO[]
  isLoading: boolean
  onSelect: (attachment: AttachmentDTO) => void
}

export function AttachmentsGrid({
  attachments,
  isLoading,
  onSelect,
}: AttachmentsGridProps) {
  const { t } = useTranslation('attachments')

  if (isLoading) {
    return (
      <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className='h-36 rounded-lg' />
        ))}
      </div>
    )
  }

  if (attachments.length === 0) {
    return <p className='py-16 text-center text-sm'>{t('empty')}</p>
  }

  return (
    <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
      {attachments.map((attachment) => (
        <button
          key={attachment.id}
          type='button'
          onClick={() => onSelect(attachment)}
          className='flex flex-col items-center gap-2 rounded-lg border bg-card p-4 text-center transition-colors hover:bg-accent/50'
        >
          {attachment.deleted && (
            <Badge variant='destructive' className='self-end'>
              {t('deleted')}
            </Badge>
          )}
          {IMAGE_TYPES.includes(attachment.type) ? (
            <AttachmentThumbnail attachment={attachment} />
          ) : (
            <FileText className='size-8 text-muted-foreground' />
          )}
          <span className='w-full truncate text-sm font-medium'>
            {attachment.filename}
          </span>
          <span className='text-xs text-muted-foreground'>
            {attachment.type}
          </span>
        </button>
      ))}
    </div>
  )
}

// AttachmentThumbnail 展示缩略图；加载中显示占位，失败/非图片时回退为图标。
function AttachmentThumbnail({ attachment }: { attachment: AttachmentDTO }) {
  const thumbnailUrl = useAttachmentThumbnailUrl(attachment.id, attachment.type)

  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt={attachment.filename}
        className='h-20 w-20 rounded object-cover'
      />
    )
  }
  return <Image className='size-8 text-muted-foreground' />
}
