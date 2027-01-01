import { type ColumnDef } from '@tanstack/react-table'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTableColumnHeader } from '@/components/data-table'
import { getStatuses, type TranslateFn } from '../data/data'
import { type Task } from '../data/schema'
import { type ProjectOption } from './tasks-provider'
import { DataTableRowActions } from './data-table-row-actions'
import { TaskTagSelect } from './task-tag-select'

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
  updateTask: (id: number, updates: Partial<Task>) => void,
  projects: ProjectOption[]
): ColumnDef<Task>[] {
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
      accessorKey: 'projectId',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('table.columns.project')}
        />
      ),
      meta: { className: 'w-32 ps-1', tdClassName: 'ps-4' },
      cell: ({ row }) => {
        const value = String(row.getValue('projectId'))
        const project = projects.find((p) => p.value === value)
        return (
          <span title={project?.path} className='inline-flex'>
            <TaskTagSelect
              ariaLabel={t('table.columns.project')}
              value={value}
              options={projects.map(({ label, value }) => ({
                label,
                value,
              }))}
              onChange={(newValue) =>
                updateTask(row.original.id, {
                  projectId: Number(newValue),
                })
              }
            />
          </span>
        )
      },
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
      id: 'actions',
      meta: { className: 'w-16' },
      cell: ({ row }) => <DataTableRowActions row={row} />,
    },
  ]
}
