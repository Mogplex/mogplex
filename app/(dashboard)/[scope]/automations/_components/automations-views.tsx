"use client"
import { useMemo, useOptimistic, useState, useTransition } from "react"
import { Plus } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import useSWR from "swr"
import { AssignmentsPane } from "@/components/panes/assignments-pane"
import { AutomationsList } from "@/components/panes/flows-pane/automations-list"
import { TriggersPane } from "@/components/panes/triggers-pane"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type AutomationsView,
  buildAutomationsHref,
  parseAutomationsView,
} from "@/lib/automations-route"

/**
 * How many items a section's list holds, read from the cache under the key
 * the section loads. With no fetcher SWR never starts a request, so a count
 * appears once its section has loaded and the tab row costs nothing: both
 * lists are heavy routes.
 */
function useSectionCount(url: string): number | undefined {
  const { data } = useSWR<unknown>(url, null)
  return Array.isArray(data) ? data.length : undefined
}

const VIEW_LABELS: Record<AutomationsView, string> = {
  flows: "Flows",
  triggers: "Triggers",
  assignments: "Assignments",
}

/**
 * Automations sections behind one URL-synced tab row (`?view=`). The page
 * head and its tab row stay mounted across every section so keyboard focus
 * survives a switch; only the selected section's content mounts. A tab's
 * count shows once its section has loaded its list.
 */
export function AutomationsViews() {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const searchParams = useSearchParams()
  const view = parseAutomationsView(searchParams.get("view"))
  // The clicked tab shows at once; the URL catches up inside the transition.
  const [shownView, setShownView] = useOptimistic(view)
  const [, startTransition] = useTransition()
  const [triggerFormOpen, setTriggerFormOpen] = useState(false)
  // Leaving Triggers (tab, Back/Forward or a link) drops the form with its
  // draft, so it never comes back reopened and blank.
  const [formView, setFormView] = useState(shownView)
  if (formView !== shownView) {
    setFormView(shownView)
    if (shownView !== "triggers") setTriggerFormOpen(false)
  }
  // Stable elements: the phone chrome keeps whatever it is given.
  const newTrigger = useMemo(
    () => (
      <Button type="button" data-testid="triggers-new" onClick={() => setTriggerFormOpen(true)}>
        <Plus aria-hidden="true" className="size-3.5" />
        New trigger
      </Button>
    ),
    []
  )
  const newTriggerPhone = useMemo(
    () => (
      <Button type="button" size="sm" data-testid="triggers-new" aria-label="New trigger" onClick={() => setTriggerFormOpen(true)}>
        <Plus aria-hidden="true" className="size-3.5" />
        New
      </Button>
    ),
    []
  )
  // Every section keeps the head's shape: a subtitle, and an action where
  // the section has one. Assignments are read-only.
  const sectionHead =
    shownView === "triggers"
      ? { description: "GitHub events that start an agent directly", action: newTrigger, phoneAction: newTriggerPhone }
      : shownView === "assignments"
        ? { description: "Legacy repository and agent pairings" }
        : undefined
  const counts: Partial<Record<AutomationsView, number>> = {
    flows: useSectionCount("/api/flows"),
    triggers: useSectionCount("/api/triggers"),
  }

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
          {counts[item] === undefined ? null : <span className="app-count">{counts[item]}</span>}
        </TabsTrigger>
      ))}
    </TabsList>
  )

  return (
    <Tabs value={shownView} onValueChange={changeView} className="gap-0">
      <AutomationsList active={shownView === "flows"} sectionTabs={sectionTabs} sectionHead={sectionHead}>
        <TabsContent value="triggers">
          <TriggersPane formOpen={triggerFormOpen} onFormOpenChange={setTriggerFormOpen} />
        </TabsContent>
        <TabsContent value="assignments">
          <AssignmentsPane />
        </TabsContent>
      </AutomationsList>
    </Tabs>
  )
}
