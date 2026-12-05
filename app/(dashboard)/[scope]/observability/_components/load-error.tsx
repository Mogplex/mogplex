import { EmptyState } from "@/components/kit/empty-state"
import { Button } from "@/components/ui/button"

export function LoadError({ subject, onRetry }: { subject: string; onRetry: () => void }) {
  return (
    <EmptyState
      role="alert"
      className="app-panel"
      title={`${subject} could not be loaded.`}
      text="Missing data is not a healthy or zero-usage result."
      actions={<Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    />
  )
}
