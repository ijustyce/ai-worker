import { createFileRoute, redirect } from '@tanstack/react-router'
import { ACCESS_TOKEN } from '@/stores/auth-store'
import { getCookie } from '@/lib/cookies'
import { SignUp } from '@/features/auth/sign-up'

export const Route = createFileRoute('/(auth)/sign-up')({
  beforeLoad: () => {
    // 已登录时直接进入首页，无需重复注册。
    if (getCookie(ACCESS_TOKEN)) {
      throw redirect({ to: '/' })
    }
  },
  component: SignUp,
})
