import { createFileRoute } from '@tanstack/react-router'
import { Flowchart } from '@/features/flowchart'

export const Route = createFileRoute('/_authenticated/flowchart/')({
  component: Flowchart,
})
