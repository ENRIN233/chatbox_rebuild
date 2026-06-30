import { createFileRoute } from '@tanstack/react-router'
import { WorldBookPanel } from '@/components/world-book/WorldBookPanel'

export const Route = createFileRoute('/settings/world-book')({
  component: RouteComponent,
})

function RouteComponent() {
  return <WorldBookPanel />
}
