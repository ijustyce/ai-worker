import { useEffect, useState } from 'react'
import { fetchAttachmentThumbnail } from '@/api/attachments'

/** 图片附件类型的缩略图预览。 */
export const IMAGE_TYPES = ['jpeg', 'jpg', 'png']

/** 附件为图片类型时懒加载缩略图，返回可用于 <img> 的 blob URL，否则为 null。 */
export function useAttachmentThumbnailUrl(
  id: number,
  type: string
): string | null {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!IMAGE_TYPES.includes(type)) return
    let url: string | null = null
    fetchAttachmentThumbnail(id).then((thumbnail) => {
      url = thumbnail
      setThumbnailUrl(thumbnail)
    })
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, type])

  return thumbnailUrl
}