import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import { getWorkerStatus, startWorker, stopWorker } from '@/api/agent'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type WorkerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** agent worker 状态弹窗：展示 worker 是否在运行，提供启动/停止按钮。 */
export function WorkerDialog({ open, onOpenChange }: WorkerDialogProps) {
  const { t } = useTranslation('projects')
  const queryClient = useQueryClient()

  // 每次打开弹窗时重新拉取一次 worker 状态，避免使用旧的缓存结果。
  const [fetchKey, setFetchKey] = useState(0)
  useEffect(() => {
    if (open) setFetchKey((k) => k + 1)
  }, [open])
  const { data, isLoading, error } = useQuery({
    queryKey: ['worker-status', fetchKey],
    queryFn: getWorkerStatus,
    enabled: open,
  })
  const running = data?.running ?? false

  const handleStart = () => {
    onOpenChange(false)
    startWorker()
      .then(() => {
        toast.success(t('worker.started'))
        queryClient.invalidateQueries({ queryKey: ['worker-status'] })
      })
      .catch(() => toast.error(t('worker.startFailed')))
  }

  const handleStop = () => {
    onOpenChange(false)
    stopWorker(false)
      .then(() => {
        toast.success(t('worker.stopped'))
        queryClient.invalidateQueries({ queryKey: ['worker-status'] })
      })
      .catch(() => toast.error(t('worker.stopFailed')))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{t('worker.title')}</DialogTitle>
          <DialogDescription>
            {isLoading
              ? t('worker.loading')
              : error
                ? t('worker.loadFailed')
                : running
                  ? t('worker.running')
                  : t('worker.stoppedText')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button disabled={running} onClick={handleStart}>
            {t('worker.start')}
          </Button>
          <Button disabled={!running} onClick={handleStop}>
            {t('worker.stop')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}