import { useState } from 'react'
import { useTranslation } from '@/i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type ProjectCreateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 创建成功后回调：项目名称与输入的项目路径。 */
  onCreated: (name: string, directory: string) => void
}

/** 创建项目弹窗：用户直接输入项目路径，路径最后一级自动填充为项目名称，可再调整。 */
export function ProjectCreateDialog({
  open,
  onOpenChange,
  onCreated,
}: ProjectCreateDialogProps) {
  const { t } = useTranslation('projects')
  const [directory, setDirectory] = useState('')
  const [name, setName] = useState('')

  // 路径输入时以末级目录名预填项目名称（用户未手动改过名称时）。
  const handleDirectoryChange = (value: string) => {
    setDirectory(value)
    const parts = value.split('/').filter(Boolean)
    if (parts.length > 1) setName(parts[parts.length - 1])
  }

  const handleCreate = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    onCreated(trimmed, directory.trim())
    setDirectory('')
    setName('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{t('createProject.dialogTitle')}</DialogTitle>
          <DialogDescription>
            {t('createProject.dialogDescription')}
          </DialogDescription>
        </DialogHeader>
        <div className='grid gap-4'>
          <div className='grid gap-2'>
            <Label htmlFor='project-directory'>{t('createProject.directory')}</Label>
            <Input
              id='project-directory'
              value={directory}
              onChange={(e) => handleDirectoryChange(e.target.value)}
              placeholder={t('createProject.directoryPlaceholder')}
            />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='project-name'>{t('createProject.name')}</Label>
            <Input
              id='project-name'
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('createProject.namePlaceholder')}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('createProject.cancel')}
          </Button>
          <Button disabled={!name.trim()} onClick={handleCreate}>
            {t('createProject.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}