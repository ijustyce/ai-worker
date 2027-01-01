import { Trans } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import { deleteAgentTask as deleteTask } from '@/api/agent'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { TasksImportDialog } from './tasks-import-dialog'
import { TasksMutateDialog } from './tasks-mutate-dialog'
import { tasksQueryKey, useTasks } from './tasks-provider'

export function TasksDialogs() {
  const { t } = useTranslation('projects')
  const queryClient = useQueryClient()
  const { open, setOpen, currentRow, setCurrentRow } = useTasks()

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteTask(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...tasksQueryKey, 'list'] })
      toast.success(t('deleteDialog.deleted'))
    },
    onError: () => toast.error(t('deleteDialog.deleteFailed')),
  })

  return (
    <>
      <TasksMutateDialog
        key='task-create'
        open={open === 'create'}
        onOpenChange={() => setOpen('create')}
      />

      <TasksImportDialog
        key='tasks-import'
        open={open === 'import'}
        onOpenChange={() => setOpen('import')}
      />

      {currentRow && (
        <>
          <TasksMutateDialog
            key={`task-update-${currentRow.id}`}
            open={open === 'update'}
            onOpenChange={() => {
              setOpen('update')
              setTimeout(() => {
                setCurrentRow(null)
              }, 500)
            }}
            currentRow={currentRow}
          />

          <ConfirmDialog
            key='task-delete'
            destructive
            open={open === 'delete'}
            onOpenChange={() => {
              setOpen('delete')
              setTimeout(() => {
                setCurrentRow(null)
              }, 500)
            }}
            handleConfirm={() => {
              if (!currentRow) return
              deleteMutation.mutate(currentRow.id)
              setOpen(null)
              setTimeout(() => {
                setCurrentRow(null)
              }, 500)
            }}
            className='max-w-md'
            title={t('deleteDialog.title', { id: currentRow.id })}
            desc={
              <Trans
                i18nKey='deleteDialog.description'
                values={{ id: currentRow.id }}
                components={{ 1: <strong />, 3: <br /> }}
              />
            }
            confirmText={t('deleteDialog.confirm')}
          />
        </>
      )}
    </>
  )
}
