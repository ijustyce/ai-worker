import { type ColumnDef } from '@tanstack/react-table'
import { SparklesIcon } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { DataTableColumnHeader } from '@/components/data-table'
import { getStatuses, type TranslateFn } from '../data/data'
import { type Task } from '../data/schema'
import { type ProjectOption } from './tasks-provider'
import { DataTableRowActions } from './data-table-row-actions'
import { TaskTagSelect, type TaskTagOption } from './task-tag-select'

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

/** 将耗时秒数格式化为可读文本（如 1h 2m 3s、2m 5s、5s）。 */
function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  if (s <= 0) return '-'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m ${sec}s`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

/** 已完成任务统计预览：鼠标悬停"已完成"按钮时显示耗时、花费、速率、tokens。
 * 使用 Tooltip 的 Portal 渲染，避免撑开表格布局。 */
function DoneStatsPreview({
  task,
  t,
  options,
  onChange,
}: {
  task: Task
  t: TranslateFn
  options: TaskTagOption[]
  onChange: (value: string) => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className='inline-flex'>
          <TaskTagSelect
            ariaLabel={t('table.columns.status')}
            value={String(task.status)}
            options={options}
            onChange={onChange}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent
        side='bottom'
        align='end'
        className='bg-popover p-3 text-popover-foreground shadow-md'
      >
        <div className='mb-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300'>
          <SparklesIcon className='size-3.5' />
          {t('stats.doneTitle')}
        </div>
        <dl className='space-y-1 text-xs'>
          <div className='flex justify-between gap-6'>
            <dt className='text-muted-foreground'>{t('stats.takes')}</dt>
            <dd>{formatDuration(task.takes)}</dd>
          </div>
          <div className='flex justify-between gap-6'>
            <dt className='text-muted-foreground'>{t('stats.cost')}</dt>
            <dd>${task.cost.toFixed(4)}</dd>
          </div>
          <div className='flex justify-between gap-6'>
            <dt className='text-muted-foreground'>{t('stats.speed')}</dt>
            <dd>{task.speed > 0 ? task.speed.toFixed(1) : '-'}</dd>
          </div>
          <div className='flex justify-between gap-6'>
            <dt className='text-muted-foreground'>{t('stats.tokens')}</dt>
            <dd>{task.tokens.toLocaleString()}</dd>
          </div>
        </dl>
      </TooltipContent>
    </Tooltip>
  )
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
      cell: ({ row }) => {
        const status = String(row.getValue('status'))
        if (status === 'done') {
          return (
            <DoneStatsPreview
              task={row.original}
              t={t}
              options={statuses.map(({ label, value }) => ({
                label,
                value,
                className: statusTagClassNames[value],
              }))}
              onChange={(value) =>
                updateTask(row.original.id, { status: value })
              }
            />
          )
        }
        return (
          <TaskTagSelect
            ariaLabel={t('table.columns.status')}
            value={status}
            options={statuses.map(({ label, value }) => ({
              label,
              value,
              className: statusTagClassNames[value],
            }))}
            onChange={(value) => updateTask(row.original.id, { status: value })}
          />
        )
      },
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
