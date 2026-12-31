import { format } from 'date-fns'
import { useTranslation } from '@/i18n'
import { Pencil, Trash2, Workflow } from 'lucide-react'
import type { Flow } from '@/api/flows'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type FlowListProps = {
  flows: Flow[]
  isLoading: boolean
  /** 是否处于搜索状态，用于区分「暂无数据」与「无匹配结果」。 */
  hasSearch: boolean
  onOpen: (flow: Flow) => void
  onDelete: (flow: Flow) => void
}

/** 流程图列表，类似文件列表：名称 + 更新时间 + 行操作（编辑/删除）。 */
export function FlowList({
  flows,
  isLoading,
  hasSearch,
  onOpen,
  onDelete,
}: FlowListProps) {
  const { t } = useTranslation('flowchart')

  const emptyText = isLoading
    ? t('list.loading')
    : hasSearch
      ? t('list.noResults')
      : t('list.empty')

  return (
    <div className='overflow-hidden rounded-lg border bg-card'>
      <Table className='min-w-[560px]'>
        <TableHeader>
          <TableRow className='bg-muted/25 hover:bg-muted/25'>
            <TableHead className='w-1/2 ps-4 text-xs font-normal text-muted-foreground'>
              {t('list.columns.name')}
            </TableHead>
            <TableHead className='w-44 text-xs font-normal text-muted-foreground'>
              {t('list.columns.updatedAt')}
            </TableHead>
            <TableHead className='w-24 pe-4 text-end text-xs font-normal text-muted-foreground'>
              <span className='sr-only'>{t('list.columns.actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {flows.length > 0 ? (
            flows.map((flow) => {
              const date = new Date(flow.updatedAt)
              return (
                <TableRow key={flow.id} className='group/flow'>
                  <TableCell className='ps-4'>
                    <button
                      type='button'
                      onClick={() => onOpen(flow)}
                      className='flex max-w-full items-center gap-2.5 text-start'
                      title={flow.name}
                    >
                      <Workflow className='size-4 shrink-0 text-blue-500' />
                      <span className='truncate font-medium group-hover/flow:underline'>
                        {flow.name}
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    <span
                      title={format(date, 'yyyy-MM-dd HH:mm')}
                      suppressHydrationWarning
                    >
                      {format(date, 'yyyy/MM/dd HH:mm')}
                    </span>
                  </TableCell>
                  <TableCell className='pe-3'>
                    <div className='flex items-center justify-end gap-0.5'>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='size-8 text-muted-foreground hover:text-foreground'
                        aria-label={t('list.edit')}
                        title={t('list.edit')}
                        onClick={() => onOpen(flow)}
                      >
                        <Pencil className='size-4' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='size-8 text-muted-foreground hover:text-destructive'
                        aria-label={t('list.delete')}
                        title={t('list.delete')}
                        onClick={() => onDelete(flow)}
                      >
                        <Trash2 className='size-4' />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })
          ) : (
            <TableRow>
              <TableCell
                colSpan={3}
                className='h-36 text-center text-sm text-muted-foreground'
              >
                {emptyText}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
