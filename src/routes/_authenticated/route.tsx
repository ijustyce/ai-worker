import { createFileRoute, redirect } from '@tanstack/react-router'
import { ACCESS_TOKEN } from '@/stores/auth-store'
import { getCookie } from '@/lib/cookies'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: ({ location }) => {
    // 未登录（本地无访问令牌）时跳转登录页，并记录来源以便登录后返回。
    if (!getCookie(ACCESS_TOKEN)) {
      throw redirect({
        to: '/sign-in',
        search: { redirect: location.pathname + location.searchStr },
      })
    }
  },
  component: AuthenticatedLayout,
})
