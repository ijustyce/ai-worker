import { z } from 'zod'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { ACCESS_TOKEN } from '@/stores/auth-store'
import { getCookie } from '@/lib/cookies'
import { SignIn } from '@/features/auth/sign-in'

const searchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/(auth)/sign-in')({
  beforeLoad: () => {
    // 已登录时直接进入首页，无需重复登录。
    if (getCookie(ACCESS_TOKEN)) {
      throw redirect({ to: '/' })
    }
  },
  component: SignIn,
  validateSearch: searchSchema,
})
