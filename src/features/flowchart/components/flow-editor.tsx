import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@/i18n'
import { ReactFlowProvider } from '@xyflow/react'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { getFlow, updateFlow, type FlowGraphPayload } from '@/api/flows'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { parseGraph } from '../lib/flow'
import { FlowCanvas } from './flow-canvas'

type FlowEditorProps = {
  /** 路由参数中的流程图 ID（字符串），非法时展示错误态。 */
  flowId: string
}

/** 流程图编辑页：从后端加载画布内容，编辑后防抖自动保存。 */
export function FlowEditor({ flowId }: FlowEditorProps) {
  const { t } = useTranslation('flowchart')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const id = Number(flowId)
  const validId = Number.isInteger(id) && id > 0 ? id : null

  const {
    data: flow,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['flows', 'detail', validId],
    queryFn: () => getFlow(validId as number),
    enabled: validId !== null,
  })

  const saveMutation = useMutation({
    mutationFn: (graph: FlowGraphPayload) =>
      updateFlow(validId as number, { graph }),
    onSuccess: (updated) => {
      // 同步详情缓存，并让列表在返回时看到最新的更新时间。
      queryClient.setQueryData(['flows', 'detail', validId], updated)
      queryClient.invalidateQueries({ queryKey: ['flows', 'list'] })
    },
    onError: () => {
      toast.error(t('toast.saveFailed'))
    },
  })

  // 画布自身维护编辑状态，initialGraph 仅在挂载时使用。
  const initialGraph = useMemo(() => parseGraph(flow?.graph), [flow])

  const loadFailed = validId === null || (error != null && !flow)

  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header fixed>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          aria-label={t('editor.back')}
          title={t('editor.back')}
          onClick={() => navigate({ to: '/flowchart' })}
        >
          <ArrowLeft />
        </Button>
        <h1 className='me-2 text-base font-medium whitespace-nowrap'>
          {flow?.name ?? t('title')}
        </h1>
        {flow ? (
          <span className='me-2 hidden text-xs whitespace-nowrap text-muted-foreground sm:inline'>
            {saveMutation.isPending ? t('editor.saving') : t('editor.saved')}
          </span>
        ) : null}
        <span className='me-2 hidden text-xs whitespace-nowrap text-muted-foreground xl:inline'>
          {t('tabHint')}
        </span>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      {/* ===== Main ===== */}
      <Main fixed className='flex flex-1 flex-col gap-4'>
        {loadFailed || isLoading || !flow ? (
          <div className='flex min-h-0 flex-1 items-center justify-center rounded-lg border bg-muted/20'>
            <div className='flex flex-col items-center gap-3 text-center'>
              <p className='text-sm text-muted-foreground'>
                {loadFailed ? t('editor.notFound') : t('editor.loading')}
              </p>
              {loadFailed ? (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => navigate({ to: '/flowchart' })}
                >
                  {t('editor.backToList')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <ReactFlowProvider>
            <FlowCanvas
              key={flow.id}
              flowId={flow.id}
              initialGraph={initialGraph}
              onGraphChange={saveMutation.mutate}
            />
          </ReactFlowProvider>
        )}
      </Main>
    </>
  )
}
