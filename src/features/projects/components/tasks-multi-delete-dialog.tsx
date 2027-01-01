'use client'

import { useState } from 'react'
import { type Table } from '@tanstack/react-table'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { deleteAgentTask as deleteTask } from '@/api/agent'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useTranslation } from '@/i18n'
import { type Task } from '../data/schema'
import { tasksQueryKey } from './tasks-provider'

type TaskMultiDeleteDialogProps<TData> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  table: Table<TData>
}

const CONFIRM_WORD = 'DELETE'

export function TasksMultiDeleteDialog<TData>({
  open,
  onOpenChange,
  table,
}: TaskMultiDeleteDialogProps<TData>) {
  const { t } = useTranslation('projects')
  const queryClient = useQueryClient()
  const [value, setValue] = useState('')

  const selectedRows = table.getFilteredSelectedRowModel().rows

  const handleDelete = () => {
    if (value.trim() !== CONFIRM_WORD) {
      toast.error(t('multiDeleteDialog.wrongWordToast'))
      return
    }

    onOpenChange(false)

    const selectedIds = selectedRows
      .map((row) => (row.original as Task).id)
      .filter((id): id is number => typeof id === 'number')

    toast.promise(
      Promise.all(selectedIds.map((id) => deleteTask(id))),
      {
        loading: t('multiDeleteDialog.toast.loading'),
        success: () => {
          setValue('')
          queryClient.invalidateQueries({
            queryKey: [...tasksQueryKey, 'list'],
          })
          table.resetRowSelection()
          return t('multiDeleteDialog.toast.success', {
            count: selectedRows.length,
          })
        },
        error: t('multiDeleteDialog.toast.error'),
      }
    )
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      form='tasks-multi-delete-form'
      disabled={value.trim() !== CONFIRM_WORD}
      title={
        <span className='text-destructive'>
          <AlertTriangle
            className='me-1 inline-block stroke-destructive'
            size={18}
          />{' '}
          {t('multiDeleteDialog.title', { count: selectedRows.length })}
        </span>
      }
      desc={
        <form
          id='tasks-multi-delete-form'
          onSubmit={(e) => {
            e.preventDefault()
            handleDelete()
          }}
          className='space-y-4'
        >
          <p className='mb-2 whitespace-pre-line'>
            {t('multiDeleteDialog.description')}
          </p>

          <Label className='my-4 flex flex-col items-start gap-1.5'>
            <span className=''>{t('multiDeleteDialog.confirmLabel')}</span>
            <Input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t('multiDeleteDialog.confirmPlaceholder')}
              autoFocus
            />
          </Label>

          <Alert variant='destructive'>
            <AlertTitle>{t('multiDeleteDialog.warningTitle')}</AlertTitle>
            <AlertDescription>
              {t('multiDeleteDialog.warningDescription')}
            </AlertDescription>
          </Alert>
        </form>
      }
      confirmText={t('multiDeleteDialog.delete')}
      destructive
    />
  )
}
