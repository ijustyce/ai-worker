import { useEffect } from 'react'
import { AxiosError } from 'axios'
import { Outlet, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { getMe } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
import { getApiErrorMessage } from '@/lib/api-error'
import { getCookie } from '@/lib/cookies'
import { cn } from '@/lib/utils'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SkipToMain } from '@/components/skip-to-main'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const navigate = useNavigate()
  const { auth } = useAuthStore()
  const { accessToken, user, setUser, reset } = auth

  // 刷新页面后恢复会话：本地有令牌但尚无用户信息时，向后端拉取当前用户。
  // 仅在会话确实失效（后端返回 401/403）时清除本地会话并返回登录页；
  // 后端宕机、网络故障等其他错误保留登录状态，仅弹窗提示。
  useEffect(() => {
    if (accessToken && !user) {
      let cancelled = false
      getMe()
        .then((u) => {
          if (!cancelled) setUser(u)
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            const status =
              error instanceof AxiosError ? error.response?.status : undefined
            if (status === 401 || status === 403) {
              reset()
              navigate({ to: '/sign-in', replace: true })
            } else {
              toast.error(
                getApiErrorMessage(error, '无法连接服务器，请稍后重试')
              )
            }
          }
        })
      return () => {
        cancelled = true
      }
    }
  }, [accessToken, user, setUser, reset, navigate])

  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <SkipToMain />
          <AppSidebar />
          <SidebarInset
            className={cn(
              // Set content container, so we can use container queries
              '@container/content',

              // If layout is fixed, set the height
              // to 100svh to prevent overflow
              'has-data-[layout=fixed]:h-svh',

              // If layout is fixed and sidebar is inset,
              // set the height to 100svh - spacing (total margins) to prevent overflow
              'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]'
            )}
          >
            {children ?? <Outlet />}
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
