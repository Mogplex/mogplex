"use client"
import { useOptimistic, useTransition } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { AssignmentsPane } from "@/components/panes/assignments-pane"
import { FlowsPane } from "@/components/panes/flows-pane"
import { TriggersPane } from "@/components/panes/triggers-pane"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type AutomationsView,
  buildAutomationsHref,
  parseAutomationsView,
} from "@/lib/automations-route"

const VIEW_LABELS: Record<AutomationsView, string> = {
  flows: "Flows",
  triggers: "Triggers",
  assignments: "Assignments",
}

/**
 * Automations sections behind one URL-synced tab row (`?view=`). Only the
 * selected section mounts, so the others never fetch.
 */
export function AutomationsViews() {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const searchParams = useSearchParams()
  const view = parseAutomationsView(searchParams.get("view"))
  // The clicked tab shows at once; the URL catches up inside the transition.
  const [shownView, setShownView] = useOptimistic(view)
  const [, startTransition] = useTransition()

  // Keep the rest of the query (`?flow=`, `?installation=`) across sections.
  const changeView = (value: string) => {
    const next = parseAutomationsView(value)
    startTransition(() => {
      setShownView(next)
      router.push(
        buildAutomationsHref(
          scope,
          new URLSearchParams(searchParams.toString()),
          next
        ),
        { scroll: false }
      )
    })
  }

  return (
    <Tabs
      value={shownView}
      onValueChange={changeView}
      className="h-full min-h-0 gap-0"
    >
      {/* Flows carries the visible "Automations" header card; the other
          sections keep one page heading without repeating the tab label. */}
      {shownView === "flows" ? null : (
        <h1 className="sr-only">Automations</h1>
      )}
      <div className="flex shrink-0 items-center border-b border-border bg-card px-3 py-1.5">
        <TabsList aria-label="Automation sections" className="h-8">
          {(Object.keys(VIEW_LABELS) as AutomationsView[]).map((item) => (
            <TabsTrigger key={item} value={item} className="px-3 text-xs">
              {VIEW_LABELS[item]}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="flows" className="min-h-0">
        <FlowsPane surface="automations" />
      </TabsContent>
      <TabsContent value="triggers" className="flex min-h-0 flex-col">
        <TriggersPane />
      </TabsContent>
      <TabsContent value="assignments" className="min-h-0 overflow-y-auto">
        <AssignmentsPane />
      </TabsContent>
    </Tabs>
  )
}
