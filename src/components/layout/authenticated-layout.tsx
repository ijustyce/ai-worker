import { useEffect } from 'react'
import { Outlet, useNavigate } from '@tanstack/react-router'
import { getMe } from '@/api/auth'
import { useAuthStore } from '@/stores/auth-store'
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

  // 刷新页面后恢复会话：本地有令牌但尚无用户信息时，向后端拉取当前用户；
  // 令牌无效或已过期时清除会话并返回登录页。
  useEffect(() => {
    if (accessToken && !user) {
      let cancelled = false
      getMe()
        .then((u) => {
          if (!cancelled) setUser(u)
        })
        .catch(() => {
          if (!cancelled) {
            reset()
            navigate({ to: '/sign-in', replace: true })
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
