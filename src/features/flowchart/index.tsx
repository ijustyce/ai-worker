import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { Plus, SearchIcon } from 'lucide-react'
import { toast } from 'sonner'
import { createFlow, deleteFlow, listFlows, type Flow } from '@/api/flows'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfigDrawer } from '@/components/config-drawer'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { FlowList } from './components/flow-list'
import { NewFlowDialog } from './components/new-flow-dialog'
import { createRootGraph } from './lib/flow'

/** 流程图列表页：支持按名称查询、查看/编辑、删除与新建。 */
export function Flowchart() {
  const { t } = useTranslation('flowchart')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Flow | null>(null)

  // 搜索输入防抖，避免每次按键都请求后端。
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ['flows', 'list', debouncedSearch],
    queryFn: () => listFlows(debouncedSearch || undefined),
  })

  const createMutation = useMutation({
    // 新建时自动携带一个根节点，进入编辑页即可直接绘制。
    mutationFn: (name: string) =>
      createFlow(name, createRootGraph(t('newNode'))),
    onSuccess: (flow) => {
      setCreateOpen(false)
      queryClient.invalidateQueries({ queryKey: ['flows', 'list'] })
      toast.success(t('toast.created', { name: flow.name }))
      navigate({
        to: '/flowchart/$flowId',
        params: { flowId: String(flow.id) },
      })
    },
    onError: () => {
      toast.error(t('toast.createFailed'))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteFlow,
    onSuccess: () => {
      setPendingDelete(null)
      queryClient.invalidateQueries({ queryKey: ['flows', 'list'] })
      toast.success(t('toast.deleted'))
    },
    onError: () => {
      toast.error(t('toast.deleteFailed'))
    },
  })

  const openFlow = (flow: Flow) => {
    navigate({
      to: '/flowchart/$flowId',
      params: { flowId: String(flow.id) },
    })
  }

  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header fixed>
        <h1 className='me-2 text-base font-medium'>{t('title')}</h1>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      {/* ===== Main ===== */}
      <Main fixed className='flex flex-1 flex-col gap-4 overflow-y-auto'>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative w-full sm:w-72'>
            <SearchIcon
              aria-hidden='true'
              className='absolute inset-s-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('list.searchPlaceholder')}
              aria-label={t('list.searchPlaceholder')}
              className='h-9 ps-8'
            />
          </div>
          <span className='text-sm text-muted-foreground'>
            {t('list.loaded', { count: flows.length })}
          </span>
          <Button
            type='button'
            size='sm'
            variant='secondary'
            className='ms-auto h-9'
            onClick={() => setCreateOpen(true)}
          >
            <Plus className='size-4' />
            {t('list.new')}
          </Button>
        </div>

        <FlowList
          flows={flows}
          isLoading={isLoading}
          hasSearch={debouncedSearch !== ''}
          onOpen={openFlow}
          onDelete={setPendingDelete}
        />
      </Main>

      <NewFlowDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        isPending={createMutation.isPending}
        onSubmit={(name) => createMutation.mutate(name)}
      />

      {/* 删除确认对话框 */}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title={t('list.delete')}
        desc={t('list.deleteDescription', {
          name: pendingDelete?.name ?? '',
        })}
        confirmText={t('list.delete')}
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id)
        }}
      />
    </>
  )
}
