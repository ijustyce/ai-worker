import { format } from 'date-fns'
import { type ColumnDef } from '@tanstack/react-table'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTableColumnHeader } from '@/components/data-table'
import { getPriorities, getStatuses, type TranslateFn } from '../data/data'
import { type Task } from '../data/schema'
import { DataTableRowActions } from './data-table-row-actions'
import { TaskTagSelect } from './task-tag-select'

const priorityTagClassNames: Record<string, string> = {
  low: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  medium:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  high: 'border-pink-200 bg-pink-50 text-pink-800 dark:border-pink-800 dark:bg-pink-950/60 dark:text-pink-300',
  critical:
    'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
}

const statusTagClassNames: Record<string, string> = {
  'to schedule':
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  scheduled:
    'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  'in progress':
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  done: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  archived:
    'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300',
}

export function getTasksColumns(
  t: TranslateFn,
  updateTask: (id: number, updates: Partial<Task>) => void
): ColumnDef<Task>[] {
  const priorities = getPriorities(t)
  const statuses = getStatuses(t)

  return [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && 'indeterminate')
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label={t('table.selectAll')}
          className='translate-y-0.5'
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={t('table.selectRow')}
          className='translate-y-0.5'
        />
      ),
      enableSorting: false,
      enableHiding: false,
      meta: { className: 'w-10' },
    },
    {
      accessorKey: 'title',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('table.columns.title')}
        />
      ),
      meta: {
        className: 'ps-1',
        tdClassName: 'ps-4',
      },
      cell: ({ row }) => {
        const title = String(row.getValue('title'))

        return (
          <span className='block truncate font-medium' title={title}>
            {title}
          </span>
        )
      },
    },
    {
      accessorKey: 'priority',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('table.columns.priority')}
        />
      ),
      meta: { className: 'w-32 ps-1', tdClassName: 'ps-4' },
      cell: ({ row }) => (
        <TaskTagSelect
          ariaLabel={t('table.columns.priority')}
          value={String(row.getValue('priority'))}
          options={priorities.map(({ label, value }) => ({
            label,
            value,
            className: priorityTagClassNames[value],
          }))}
          onChange={(value) => updateTask(row.original.id, { priority: value })}
        />
      ),
      filterFn: (row, id, value) => {
        return value.includes(row.getValue(id))
      },
    },
    {
      accessorKey: 'status',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('table.columns.status')}
        />
      ),
      meta: { className: 'w-32 ps-1', tdClassName: 'ps-4' },
      cell: ({ row }) => (
        <TaskTagSelect
          ariaLabel={t('table.columns.status')}
          value={String(row.getValue('status'))}
          options={statuses.map(({ label, value }) => ({
            label,
            value,
            className: statusTagClassNames[value],
          }))}
          onChange={(value) => updateTask(row.original.id, { status: value })}
        />
      ),
      filterFn: (row, id, value) => {
        return value.includes(row.getValue(id))
      },
    },
    {
      accessorKey: 'dueDate',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('table.columns.dueDate')}
        />
      ),
      meta: { className: 'w-36 ps-1', tdClassName: 'ps-4' },
      cell: ({ row }) => {
        const dueDate = row.getValue<Date | null>('dueDate')
        // dueDate 可能为 null 或无效日期，避免 date-fns format 抛出 RangeError
        return <div>{dueDate && !Number.isNaN(dueDate.getTime()) ? format(dueDate, 'yyyy-MM-dd') : ''}</div>
      },
    },
    {
      id: 'actions',
      meta: { className: 'w-16' },
      cell: ({ row }) => <DataTableRowActions row={row} />,
    },
  ]
}
