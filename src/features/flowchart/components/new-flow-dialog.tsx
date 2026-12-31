import { useState } from 'react'
import { useTranslation } from '@/i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

type NewFlowDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  isPending: boolean
  onSubmit: (name: string) => void
}

/** 新建流程图对话框：仅需输入名称。 */
export function NewFlowDialog({
  open,
  onOpenChange,
  isPending,
  onSubmit,
}: NewFlowDialogProps) {
  const { t } = useTranslation('flowchart')
  const [name, setName] = useState('')

  // 关闭时清空输入，避免下次打开残留。
  const handleOpenChange = (next: boolean) => {
    if (!next) setName('')
    onOpenChange(next)
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || isPending) return
    onSubmit(trimmed)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className='sm:max-w-sm'>
        <DialogHeader>
          <DialogTitle>{t('create.title')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className='grid gap-4'>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('create.namePlaceholder')}
            aria-label={t('create.namePlaceholder')}
            autoFocus
          />
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => handleOpenChange(false)}
            >
              {t('create.cancel')}
            </Button>
            <Button type='submit' disabled={!name.trim() || isPending}>
              {t('create.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
