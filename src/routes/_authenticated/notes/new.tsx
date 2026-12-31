import { createFileRoute } from '@tanstack/react-router'
import { NewNotePage } from '@/features/notes/components/note-editor-page'

export const Route = createFileRoute('/_authenticated/notes/new')({
  component: NewNotePage,
})
