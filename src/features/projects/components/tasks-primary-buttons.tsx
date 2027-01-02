import { Plus, Bot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n'
import { useTasks } from './tasks-provider'
import { WorkerDialog } from './worker-dialog'
import { useState } from 'react'

export function TasksPrimaryButtons() {
  const { t } = useTranslation('projects')
  const { setOpen } = useTasks()
  const [workerOpen, setWorkerOpen] = useState(false)
  return (
    <div className='flex gap-2'>
      <Button variant='secondary' onClick={() => setOpen('create')}>
        <span>{t('create')}</span> <Plus size={18} />
      </Button>
      <Button variant='secondary' onClick={() => setWorkerOpen(true)}>
        <span>{t('worker.button')}</span> <Bot size={18} />
      </Button>
      <WorkerDialog open={workerOpen} onOpenChange={setWorkerOpen} />
    </div>
  )
}