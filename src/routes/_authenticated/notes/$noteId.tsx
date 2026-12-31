import { createFileRoute } from '@tanstack/react-router'
import { NoteEditorPage } from '@/features/notes/components/note-editor-page'

export const Route = createFileRoute('/_authenticated/notes/$noteId')({
  component: RouteComponent,
})

// eslint-disable-next-line react-refresh/only-export-components
function RouteComponent() {
  const { noteId } = Route.useParams()
  return <NoteEditorPage noteId={noteId} />
}