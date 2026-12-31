import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronsUpDown,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import {
  createWorkspace,
  deleteWorkspace,
  getCurrentWorkspace,
  listWorkspaces,
  reorderWorkspaces,
  selectWorkspace,
  type Workspace,
} from '@/api/workspaces'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { ConfirmDialog } from '@/components/confirm-dialog'

/** 工作区切换器：列表/选择/新建/删除/排序均与后端 /api/space 接口集成。 */
export function WorkspaceSwitcher() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [open, setOpen] = React.useState(false)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [name, setName] = React.useState('')
  const [pendingDelete, setPendingDelete] = React.useState<Workspace | null>(
    null
  )

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: listWorkspaces,
  })
  const { data: current } = useQuery({
    queryKey: ['workspace-current'],
    queryFn: getCurrentWorkspace,
  })

  const selectMutation = useMutation({
    mutationFn: selectWorkspace,
    onSuccess: () => {
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: ['workspace-current'] })
    },
  })

  const createMutation = useMutation({
    mutationFn: createWorkspace,
    onSuccess: (workspace) => {
      setCreateOpen(false)
      setName('')
      // 新建后直接切换到该工作区
      selectMutation.mutate(workspace.id)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteWorkspace,
    onSuccess: () => {
      setPendingDelete(null)
      // 删除的可能是当前选中项，选择状态一并刷新
      queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      queryClient.invalidateQueries({ queryKey: ['workspace-current'] })
    },
  })

  // 排序：本地乐观更新顺序，成功后由后端返回顺序兜底校正
  const reorderMutation = useMutation({
    mutationFn: reorderWorkspaces,
    onSuccess: (ordered) => {
      queryClient.setQueryData(['workspaces'], ordered)
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] })
    },
  })

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || createMutation.isPending) return
    createMutation.mutate(trimmed)
  }

  const moveWorkspace = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= workspaces.length) return
    const reordered = [...workspaces]
    ;[reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ]
    queryClient.setQueryData(['workspaces'], reordered)
    reorderMutation.mutate(reordered.map((workspace) => workspace.id))
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size='lg'
                className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
              >
                <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
                  <Layers className='size-4' />
                </div>
                <span className='truncate font-semibold'>
                  {current?.name ?? t('workspaceSwitcher.placeholder')}
                </span>
                <ChevronsUpDown className='ms-auto' />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className='z-[60] w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg p-2'
              align='start'
              side='bottom'
              sideOffset={4}
            >
              <DropdownMenuLabel className='text-xs text-muted-foreground'>
                {t('workspaceSwitcher.label')}
              </DropdownMenuLabel>
              {workspaces.length === 0 && (
                <div className='px-2 py-1.5 text-sm text-muted-foreground'>
                  {t('workspaceSwitcher.empty')}
                </div>
              )}
              {workspaces.map((workspace, index) => (
                <DropdownMenuItem
                  key={workspace.id}
                  onClick={() => selectMutation.mutate(workspace.id)}
                  className='group/workspace-item gap-2 px-3 py-2'
                >
                  <span className='flex-1 truncate'>{workspace.name}</span>
                  {current?.id === workspace.id && (
                    <Check className='size-4 shrink-0' />
                  )}
                  {/* 悬停显示的操作按钮：上移 / 下移 / 删除 */}
                  <span className='hidden shrink-0 items-center gap-0.5 group-hover/workspace-item:flex'>
                    <button
                      type='button'
                      aria-label={t('workspaceSwitcher.moveUp')}
                      disabled={index === 0 || reorderMutation.isPending}
                      onClick={(event) => {
                        event.stopPropagation()
                        moveWorkspace(index, -1)
                      }}
                      className='rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30'
                    >
                      <ArrowUp className='size-3.5' />
                    </button>
                    <button
                      type='button'
                      aria-label={t('workspaceSwitcher.moveDown')}
                      disabled={
                        index === workspaces.length - 1 ||
                        reorderMutation.isPending
                      }
                      onClick={(event) => {
                        event.stopPropagation()
                        moveWorkspace(index, 1)
                      }}
                      className='rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30'
                    >
                      <ArrowDown className='size-3.5' />
                    </button>
                    <button
                      type='button'
                      aria-label={t('workspaceSwitcher.deleteWorkspace')}
                      onClick={(event) => {
                        event.stopPropagation()
                        setOpen(false)
                        setPendingDelete(workspace)
                      }}
                      className='rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
                    >
                      <Trash2 className='size-3.5' />
                    </button>
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className='gap-2 px-3 py-2'
                onClick={() => {
                  setOpen(false)
                  setCreateOpen(true)
                }}
              >
                <div className='flex size-6 items-center justify-center rounded-md border bg-background'>
                  <Plus className='size-4' />
                </div>
                <div className='font-medium text-muted-foreground'>
                  {t('workspaceSwitcher.newWorkspace')}
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      {/* 下拉打开时的遮罩层 */}
      {open &&
        createPortal(
          <div
            className='fixed inset-0 z-50 bg-black/50'
            aria-hidden='true'
            onClick={() => setOpen(false)}
          />,
          document.body
        )}

      {/* 新建工作区对话框 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className='sm:max-w-sm'>
          <DialogHeader>
            <DialogTitle>{t('workspaceSwitcher.newWorkspace')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className='grid gap-4'>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('workspaceSwitcher.namePlaceholder')}
              autoFocus
            />
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setCreateOpen(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type='submit'
                disabled={!name.trim() || createMutation.isPending}
              >
                {t('common.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title={t('workspaceSwitcher.deleteWorkspace')}
        desc={t('workspaceSwitcher.deleteDescription', {
          name: pendingDelete?.name ?? '',
        })}
        confirmText={t('common.delete')}
        destructive
        isLoading={deleteMutation.isPending}
        handleConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id)
        }}
      />
    </>
  )
}
