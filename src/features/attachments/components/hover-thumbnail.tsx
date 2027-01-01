import type { ReactNode } from 'react'
import { useAttachmentThumbnailUrl } from './use-attachment-thumbnail-url'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** 鼠标悬停时展示附件缩略图（懒加载）。 */
export function HoverThumbnail({
  attachment,
  children,
}: {
  attachment: { id: number; type: string }
  children: ReactNode
}) {
  const thumbnailUrl = useAttachmentThumbnailUrl(
    attachment.id,
    attachment.type
  )

  if (!thumbnailUrl) return <>{children}</>

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className='border bg-background p-2 text-foreground'>
        <img
          src={thumbnailUrl}
          alt=''
          className='max-h-64 max-w-64 rounded object-contain'
        />
      </TooltipContent>
    </Tooltip>
  )
}