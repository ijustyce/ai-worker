import { useRef } from 'react'
import { useTranslation } from '@/i18n'
import { X } from 'lucide-react'
import { type AttachmentDTO } from '@/api/attachments'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HoverThumbnail } from './hover-thumbnail'

type AttachmentUploadProps = {
  /** 已选择的待上传文件（新建时随任务保存一起上传）。 */
  pendingFiles: File[]
  onPendingFilesChange: (files: File[]) => void
  /** 已存在的附件（编辑时从后端查询展示）。 */
  existing?: AttachmentDTO[]
  onRemoveExisting?: (attachment: AttachmentDTO) => void
}

export function AttachmentUpload({
  pendingFiles,
  onPendingFilesChange,
  existing = [],
  onRemoveExisting,
}: AttachmentUploadProps) {
  const { t } = useTranslation('attachments')
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className='space-y-2'>
      <input
        ref={inputRef}
        type='file'
        multiple
        className='hidden'
        onChange={(e) => {
          // 追加本次选择的文件，避免后一次选择覆盖先前的选择。
          const added = [...(e.target.files ?? [])]
          onPendingFilesChange([...pendingFiles, ...added])
          e.target.value = ''
        }}
      />
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={() => inputRef.current?.click()}
      >
        {t('upload.select')}
      </Button>

      {(pendingFiles.length > 0 || existing.length > 0) && (
        <ul className='flex flex-wrap gap-2'>
          {pendingFiles.map((file, index) => (
            <li key={`pending-${index}`}>
              <Badge variant='secondary' className='gap-1 pe-1'>
                <span className='max-w-40 truncate'>{file.name}</span>
                <button
                  type='button'
                  aria-label={t('upload.remove')}
                  className='rounded-full p-0.5 hover:bg-accent'
                  onClick={() =>
                    onPendingFilesChange(
                      pendingFiles.filter((_, i) => i !== index)
                    )
                  }
                >
                  <X className='size-3' />
                </button>
              </Badge>
            </li>
          ))}
          {existing.map((attachment) => (
            <li key={`existing-${attachment.id}`}>
              <HoverThumbnail attachment={attachment}>
                <Badge variant='outline' className='gap-1 pe-1'>
                  <span className='max-w-40 truncate'>
                    {attachment.filename}
                  </span>
                  {onRemoveExisting && (
                    <button
                      type='button'
                      aria-label={t('upload.remove')}
                      className='rounded-full p-0.5 hover:bg-accent'
                      onClick={() => onRemoveExisting(attachment)}
                    >
                      <X className='size-3' />
                    </button>
                  )}
                </Badge>
              </HoverThumbnail>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}