'use client'

import { useSyncExternalStore } from 'react'
import { getDeploymentFailureRevision, getServerDeploymentFailureRevision, setDeploymentFailure, subscribeDeploymentFailure } from '@/lib/deployment-failure-store'
import { SCHEMA_DRIFT_MESSAGE } from '@/lib/schema-drift'

export function DeploymentFailureNotice() {
  const revision = useSyncExternalStore(subscribeDeploymentFailure, getDeploymentFailureRevision, getServerDeploymentFailureRevision)
  if (!revision) return null

  // The region stays mounted and only the message is keyed, so Dismiss keeps
  // keyboard focus. A re-announced failure replaces the message with text that
  // differs per revision (the hidden attempt count): common screen reader and
  // browser pairs skip a live-region update whose text is identical to the
  // previous one. `aria-live` looks redundant beside `role="alert"` but is
  // load-bearing: Radix modal dialogs call aria-hidden's `hideOthers`, which
  // keeps only `[aria-live]` elements out of the hidden subtree, so without it
  // the notice is hidden from assistive tech whenever a dialog is open.
  // Its top comes from --app-drift-notice-top, which the phone shell sets
  // below its 56px chrome (app/dashboard.css) so navigation stays usable.
  return (
    <div role="alert" aria-live="assertive" className="fixed top-[var(--app-drift-notice-top,1rem)] left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-4 rounded-lg border border-border bg-background p-4 text-sm text-foreground shadow-lg">
      <p key={revision} className="min-w-0 flex-1">
        {SCHEMA_DRIFT_MESSAGE}
        {revision > 1 ? <span className="sr-only"> Attempt {revision}.</span> : null}
      </p>
      <button type="button" onClick={() => setDeploymentFailure(false)} className="shrink-0 rounded text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        Dismiss
      </button>
    </div>
  )
}
