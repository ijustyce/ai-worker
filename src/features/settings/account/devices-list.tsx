import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/i18n'
import { Loader2, LogOut, MonitorSmartphone } from 'lucide-react'
import { toast } from 'sonner'
import { listDevices, revokeDevice, type UserDevice } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { redirectToSignIn } from '@/lib/redirect'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

/** 简化展示 User-Agent：过长时截断。 */
function shortAgent(userAgent: string): string {
  if (!userAgent) return '—'
  return userAgent.length > 80 ? `${userAgent.slice(0, 80)}…` : userAgent
}

function formatDateTime(value: string): string {
  if (!value) return '—'
  return new Date(value).toLocaleString()
}

export function DevicesList() {
  const { t } = useTranslation('settings')
  const reset = useAuthStore((state) => state.auth.reset)
  const queryClient = useQueryClient()
  const [revokingId, setRevokingId] = useState<number | null>(null)

  const {
    data: devices = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['user-devices'],
    queryFn: listDevices,
  })

  if (isError) {
    // 加载失败时提示一次即可，组件保持可重试。
    toast.error(getApiErrorMessage(error, t('devices.loadError')))
  }

  async function onRevoke(device: UserDevice) {
    setRevokingId(device.id)
    try {
      await revokeDevice(device.id)
      toast.success(t('devices.revokeSuccess'))
      if (device.current) {
        // 吊销的是当前设备：本机会话已失效，跳转登录页重新登录。
        reset()
        redirectToSignIn()
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['user-devices'] })
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('devices.revokeError')))
    } finally {
      setRevokingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Loader2 className='size-4 animate-spin' />
        {t('devices.loading')}
      </div>
    )
  }

  if (devices.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        {t('devices.empty')}
      </p>
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('devices.userAgent')}</TableHead>
          <TableHead>{t('devices.ip')}</TableHead>
          <TableHead>{t('devices.loginAt')}</TableHead>
          <TableHead>{t('devices.lastSeen')}</TableHead>
          <TableHead className='w-24' />
        </TableRow>
      </TableHeader>
      <TableBody>
        {devices.map((device) => (
          <TableRow key={device.id}>
            <TableCell className='max-w-64' title={device.userAgent}>
              <span className='flex items-center gap-2'>
                <MonitorSmartphone className='size-4 shrink-0 text-muted-foreground' />
                <span className='truncate'>{shortAgent(device.userAgent)}</span>
                {device.current && (
                  <Badge>{t('devices.current')}</Badge>
                )}
              </span>
            </TableCell>
            <TableCell>{device.ip || '—'}</TableCell>
            <TableCell>{formatDateTime(device.loginAt)}</TableCell>
            <TableCell>{formatDateTime(device.lastSeen)}</TableCell>
            <TableCell>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant='destructive'
                    size='sm'
                    aria-label={t('devices.revoke')}
                  >
                    {revokingId === device.id ? (
                      <Loader2 className='animate-spin' />
                    ) : (
                      <LogOut />
                    )}
                    {t('devices.revoke')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t('devices.revokeConfirmTitle')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('devices.revokeConfirmDesc')}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>
                      {t('devices.cancel')}
                    </AlertDialogCancel>
                    <AlertDialogAction onClick={() => void onRevoke(device)}>
                      {t('devices.revoke')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
