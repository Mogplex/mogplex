"use client"
import { useOptimistic, useTransition } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { AssignmentsPane } from "@/components/panes/assignments-pane"
import { AutomationsList } from "@/components/panes/flows-pane/automations-list"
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
 * Automations sections behind one URL-synced tab row (`?view=`). The page
 * head and its tab row stay mounted across every section so keyboard focus
 * survives a switch; only the selected section's content mounts, so the
 * others never fetch.
 */
export function AutomationsViews() {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const searchParams = useSearchParams()
  const view = parseAutomationsView(searchParams.get("view"))
  // The clicked tab shows at once; the URL catches up inside the transition.
  const [shownView, setShownView] = useOptimistic(view)
  const [, startTransition] = useTransition()

  // Keep the rest of the query (`?installation=`) across sections.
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

  // Radix tabs keep their roles; the kit classes give them the 28px look.
  const sectionTabs = (
    <TabsList aria-label="Automation sections" className="app-subnav h-auto w-auto">
      {(Object.keys(VIEW_LABELS) as AutomationsView[]).map((item) => (
        <TabsTrigger
          key={item}
          value={item}
          className="app-tab data-[state=active]:bg-[var(--wash)]"
        >
          {VIEW_LABELS[item]}
        </TabsTrigger>
      ))}
    </TabsList>
  )

  return (
    <Tabs value={shownView} onValueChange={changeView} className="gap-0">
      <AutomationsList active={shownView === "flows"} sectionTabs={sectionTabs}>
        <TabsContent value="triggers">
          <TriggersPane />
        </TabsContent>
        <TabsContent value="assignments">
          <AssignmentsPane />
        </TabsContent>
      </AutomationsList>
    </Tabs>
  )
}
