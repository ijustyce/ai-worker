import { createFileRoute } from '@tanstack/react-router'
import { FlowEditor } from '@/features/flowchart/components/flow-editor'

export const Route = createFileRoute('/_authenticated/flowchart/$flowId')({
  component: RouteComponent,
})

// eslint-disable-next-line react-refresh/only-export-components
function RouteComponent() {
  const { flowId } = Route.useParams()
  return <FlowEditor flowId={flowId} />
}
