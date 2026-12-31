import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/')({
  beforeLoad: () => {
    // 首页默认跳转到笔记页面。
    throw redirect({ to: '/notes' })
  },
})