import { DotsHorizontalIcon } from '@radix-ui/react-icons'
import { type Row } from '@tanstack/react-table'
import { Archive, ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { taskSchema } from '../data/schema'
import { useTranslation } from '@/i18n'
import { useTasks } from './tasks-provider'

type DataTableRowActionsProps<TData> = {
  row: Row<TData>
}

export function DataTableRowActions<TData>({
  row,
}: DataTableRowActionsProps<TData>) {
  const { t } = useTranslation('projects')
  const task = taskSchema.parse(row.original)

  const { setOpen, setCurrentRow, archiveTask, moveTask, tasks } = useTasks()

  const taskIndex = tasks.findIndex((item) => item.id === task.id)

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          className='flex h-8 w-8 p-0 data-[state=open]:bg-muted'
        >
          <DotsHorizontalIcon className='h-4 w-4' />
          <span className='sr-only'>{t('rowActions.openMenu')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-40'>
        <DropdownMenuItem
          onClick={() => {
            setCurrentRow(task)
            setOpen('update')
          }}
        >
          {t('rowActions.edit')}
        </DropdownMenuItem>
        <DropdownMenuItem disabled>{t('rowActions.copy')}</DropdownMenuItem>
        <DropdownMenuItem
          disabled={taskIndex <= 0}
          onClick={() => moveTask(task.id, 'up')}
        >
          {t('rowActions.moveUp')}
          <DropdownMenuShortcut>
            <ArrowUp size={16} />
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={taskIndex < 0 || taskIndex >= tasks.length - 1}
          onClick={() => moveTask(task.id, 'down')}
        >
          {t('rowActions.moveDown')}
          <DropdownMenuShortcut>
            <ArrowDown size={16} />
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={task.status === 'archived'}
          onClick={() => archiveTask(task.id)}
        >
          {t('rowActions.archive')}
          <DropdownMenuShortcut>
            <Archive size={16} />
          </DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            setCurrentRow(task)
            setOpen('delete')
          }}
        >
          {t('rowActions.delete')}
          <DropdownMenuShortcut>
            <Trash2 size={16} />
          </DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
