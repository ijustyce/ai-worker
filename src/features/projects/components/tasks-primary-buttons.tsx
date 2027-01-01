import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n'
import { useTasks } from './tasks-provider'

export function TasksPrimaryButtons() {
  const { t } = useTranslation('projects')
  const { setOpen } = useTasks()
  return (
    <div className='flex gap-2'>
      <Button variant='secondary' onClick={() => setOpen('create')}>
        <span>{t('create')}</span> <Plus size={18} />
      </Button>
    </div>
  )
}