import { useEffect, useState } from 'react'
import { useTranslation } from '@/i18n'
import { toast } from 'sonner'
import {
  type AttachmentDTO,
  listAttachments,
  downloadAttachment,
  scanOrphanAttachments,
  purgeOrphanAttachments,
} from '@/api/attachments'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { AttachmentsDetailDialog } from './components/attachments-detail-dialog'
import { AttachmentsGrid } from './components/attachments-grid'
import { AttachmentsPagination } from './components/attachments-pagination'

const PAGE_SIZE = 24

export function Attachments() {
  const { t } = useTranslation('attachments')
  const [attachments, setAttachments] = useState<AttachmentDTO[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [selected, setSelected] = useState<AttachmentDTO | null>(null)
  // 残留操作确认弹窗：scan-残留扫描，purge-删除残留，null-关闭。
  const [orphanAction, setOrphanAction] = useState<'scan' | 'purge' | null>(
    null
  )

  const refresh = async (nextPage: number) => {
    setIsLoading(true)
    try {
      const res = await listAttachments({
        page: nextPage,
        pageSize: PAGE_SIZE,
        includeDeleted: true,
      })
      setAttachments(res.data)
      setTotal(res.total)
    } catch {
      // 错误已通过 axios 拦截器提示。
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    // 挂载后加载；延迟到微任务，避免在 effect 同步执行 setState。
    void Promise.resolve().then(() => refresh(page))
  }, [page])

  return (
    <>
      {/* ===== Top Heading ===== */}
      <Header fixed>
        <h1 className='me-2 text-base font-medium'>{t('title')}</h1>
        <Button
          size='sm'
          variant='outline'
          onClick={() => setOrphanAction('scan')}
        >
          {t('orphan.scan')}
        </Button>
        <Button
          size='sm'
          variant='outline'
          onClick={() => setOrphanAction('purge')}
        >
          {t('orphan.purge')}
        </Button>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      {/* ===== Main ===== */}
      <Main className='flex flex-1 flex-col gap-4 pt-2 sm:gap-6'>
        <AttachmentsGrid
          attachments={attachments}
          isLoading={isLoading}
          onSelect={setSelected}
        />
        {!isLoading && attachments.length > 0 && (
          <AttachmentsPagination
            page={page}
            total={total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </Main>

      <AttachmentsDetailDialog
        attachment={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
        onDownload={async () => {
          if (!selected) return
          try {
            await downloadAttachment(selected.id, selected.filename)
          } catch {
            // downloadAttachment 已通过 axios 错误处理弹出提示。
          }
        }}
      />
      <ConfirmDialog
        open={orphanAction !== null}
        onOpenChange={(open) => {
          if (!open) setOrphanAction(null)
        }}
        title={t(
          orphanAction === 'scan' ? 'orphan.scanTitle' : 'orphan.purgeTitle'
        )}
        desc={t(
          orphanAction === 'scan' ? 'orphan.scanDesc' : 'orphan.purgeDesc'
        )}
        destructive={orphanAction === 'purge'}
        handleConfirm={async () => {
          if (orphanAction === 'scan') {
            try {
              const res = await scanOrphanAttachments()
              toast.success(
                t('orphan.scanResult', res as unknown as Record<string, number>)
              )
              setOrphanAction(null)
              refresh(page)
            } catch {
              // scanOrphanAttachments 已通过 axios 错误处理弹出提示。
            }
          } else {
            try {
              const res = await purgeOrphanAttachments()
              toast.success(
                t(
                  'orphan.purgeResult',
                  res as unknown as Record<string, number>
                )
              )
              setOrphanAction(null)
              refresh(page)
            } catch {
              // purgeOrphanAttachments 已通过 axios 错误处理弹出提示。
            }
          }
        }}
      />
    </>
  )
}
