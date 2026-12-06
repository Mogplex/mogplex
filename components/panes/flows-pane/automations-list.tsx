"use client"

import { useCallback, useMemo, useState, type ReactNode, type SetStateAction } from "react"
import { createPortal } from "react-dom"
import { useParams, useRouter } from "next/navigation"
import { ArrowRight } from "iconoir-react"
import useSWR from "swr"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { useActiveTeamId } from "@/components/active-scope-provider"
import { Page, PageHead } from "@/components/kit/page-head"
import { TabsContent } from "@/components/ui/tabs"
import {
  automationListCounts,
  filterAutomations,
  formatRunCostUsd,
  type AutomationListFilter,
} from "@/lib/flows/automation-list"
import type { FlowStarterTemplateId } from "@/lib/flows/templates"
import { buildAutomationEditorHref } from "@/lib/automations-route"
import { scopedHref } from "@/lib/scoped-href"
import type { Flow } from "@/lib/types"
import {
  AutomationPrimaryAction,
  AutomationsFilterBar,
  type AutomationCreateState,
} from "./automations-page-chrome"
import { AutomationDetailCard } from "./automation-detail-card"
import { AutomationsTemplateRow } from "./automations-list-templates"
import { AutomationsTable } from "./automations-list-table"
import { installationAccountLabel } from "./start-filter-fields"
import { DeleteTemplateDialog } from "./template-dialogs"
import { FlowTemplatePicker } from "./template-picker-popover"
import type { Installation } from "./types"
import { useAutomationListActions } from "./use-automation-list-actions"
import { useFlowCreateBrowseState } from "./use-flow-create-browse-state"
import { useFlowCrudHandlers } from "./use-flow-crud-handlers"
import { useFlowTemplatePages } from "./use-flow-template-pages"
import { useFlowTemplateHandlers } from "./use-flow-template-handlers"
import { useFlowTemplateState } from "./use-flow-template-state"
import { useAutomationSelection } from "./use-wide-list"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || `API error: ${response.status}`)
  }
  return response.json()
}

const CREATE_DISABLED_REASON: Record<Exclude<AutomationCreateState, "ready">, string> = {
  loading: "Loading your GitHub connections…",
  "needs-connection": "Connect GitHub to create an automation from a template.",
}

/**
 * The Automations page: its head with the Flows / Triggers / Assignments row
 * (`sectionTabs`), and, while `active`, the flows list: counts, search and
 * filter, one-click templates, and the table of automations. Creating or
 * opening one goes to its editor. Another section renders `children` under
 * the same head, so the tab row never remounts; the list's requests wait
 * until it is active.
 */
export function AutomationsList({
  active,
  sectionTabs,
  sectionHead,
  children,
}: {
  active: boolean
  sectionTabs: ReactNode
  /** The subtitle and primary action of another section, so the head keeps its shape. */
  sectionHead?: { description: ReactNode; action?: ReactNode; phoneAction?: ReactNode }
  children?: ReactNode
}) {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const activeTeamId = useActiveTeamId()
  const compact = useIsCompactShell()
  // The top bar's action slot takes a stable element; "New" portals into it.
  const [phoneSlot, setPhoneSlot] = useState<HTMLSpanElement | null>(null)
  const phoneSlotElement = useMemo(() => <span ref={setPhoneSlot} className="contents" />, [])
  const { data: flows, mutate: mutateFlows, isLoading } = useSWR<Flow[]>(active ? "/api/flows" : null, fetcher)
  const { data: installations } = useSWR<Installation[]>(active ? "/api/github/installations" : null, fetcher)
  const [filter, setFilter] = useState<AutomationListFilter>("all")
  const [search, setSearch] = useState("")
  const [creatingTemplateId, setCreatingTemplateId] = useState<FlowStarterTemplateId | null>(null)
  // From 1280px a row click selects and the detail card shows it; the first
  // row is selected until another is picked or the selection is filtered out.

  const editorHref = useCallback(
    (flowId: string, tab?: "runs") => buildAutomationEditorHref(scope, flowId, { tab }),
    [scope],
  )
  // Creating selects the new automation; on this page that means opening it.
  const selectCreatedFlow = useCallback(
    (action: SetStateAction<string | null>) => {
      const flowId = typeof action === "function" ? action(null) : action
      if (flowId) router.push(editorHref(flowId))
    },
    [editorHref, router],
  )

  const browse = useFlowCreateBrowseState({ installations })
  const templateState = useFlowTemplateState()
  const templatePages = useFlowTemplatePages(activeTeamId, active)
  const { createFlow } = useFlowCrudHandlers({
    createInstallationId: browse.createInstallationId,
    createRepository: browse.createRepository,
    setIsCreating: browse.setIsCreating,
    setSelectedFlowId: selectCreatedFlow,
    setTemplatePickerOpen: templateState.setTemplatePickerOpen,
    selectedFlow: undefined,
    activeTeamId,
    mutateFlows,
  })
  const { deleteSavedTemplate } = useFlowTemplateHandlers({
    ...templateState,
    ...templatePages,
    selectedFlow: undefined,
    draft: null,
    dirty: false,
    activeTeamId,
    persistFlow: async () => false,
  })
  const { duplicateFlow, deleteFlow } = useAutomationListActions({ activeTeamId, mutateFlows })

  const createState: AutomationCreateState =
    installations === undefined ? "loading" : installations.length > 0 ? "ready" : "needs-connection"
  const { counts, costLast7dUsd } = useMemo(() => automationListCounts(flows ?? []), [flows])
  const accountLabels = useMemo(
    () => new Map((installations ?? []).map((installation) => [installation.installation_id, installationAccountLabel(installation)])),
    [installations],
  )
  // Search covers account logins, which the removed account filter used to.
  const searchAccounts = useMemo(
    () =>
      (installations ?? []).map((installation) => ({
        installationId: installation.installation_id,
        login: installationAccountLabel(installation),
        accountType: installation.account_type,
      })),
    [installations],
  )
  const visibleFlows = useMemo(
    () => filterAutomations(flows ?? [], filter, search, searchAccounts),
    [filter, flows, search, searchAccounts],
  )

  const { selectedFlow, selection } = useAutomationSelection(visibleFlows, (flow) => router.push(editorHref(flow.id)))
  const rowActions = {
    editorHref,
    onDuplicate: (flow: Flow) => void duplicateFlow(flow),
    onDelete: (flow: Flow) => void deleteFlow(flow),
  }

  const createFromTemplate = async (templateId: FlowStarterTemplateId) => {
    setCreatingTemplateId(templateId)
    try {
      await createFlow(templateId)
    } finally {
      setCreatingTemplateId(null)
    }
  }

  const templatePicker = (trigger: React.ReactNode) => (
    <FlowTemplatePicker
      open={templateState.templatePickerOpen}
      onOpenChange={templateState.setTemplatePickerOpen}
      side="bottom"
      align="end"
      isCreating={browse.isCreating}
      installations={installations ?? []}
      createInstallationId={browse.createInstallationId}
      onCreateInstallationChange={browse.setCreateInstallationId}
      createRepository={browse.createRepository}
      onCreateRepositoryChange={browse.setCreateRepository}
      createRepositoryOptions={browse.createRepositoryOptions}
      personalTemplates={templatePages.personalTemplates}
      personalTemplatesHaveMore={templatePages.personalTemplatesHaveMore}
      personalTemplatesLoadingMore={templatePages.personalTemplatesLoadingMore}
      onLoadMorePersonalTemplates={templatePages.loadMorePersonalTemplates}
      teamTemplates={templatePages.teamTemplates}
      teamTemplatesHaveMore={templatePages.teamTemplatesHaveMore}
      teamTemplatesLoadingMore={templatePages.teamTemplatesLoadingMore}
      onLoadMoreTeamTemplates={templatePages.loadMoreTeamTemplates}
      teamTemplatesCanWrite={templatePages.teamTemplatesCanWrite}
      savingTemplate={templateState.savingTemplate}
      selectedFlow={null}
      activeTeamId={activeTeamId}
      onCreateFlow={(templateId, savedTemplate, savedTemplateScope) =>
        void createFlow(templateId, savedTemplate, savedTemplateScope)
      }
      onDeleteTemplate={(template, templateScope) => {
        templateState.setTemplatePickerOpen(false)
        templateState.setTemplateDeleteTarget({ template, scope: templateScope })
      }}
      onSaveAsTemplate={() => undefined}
      trigger={trigger}
    />
  )
  const connectionsHref = scopedHref(scope, "/connections")
  const newButton = (
    <AutomationPrimaryAction createState={createState} connectionsHref={connectionsHref} testId="automations-new" compact={compact} />
  )
  // One picker at a time: in the page head on a desktop, in the top bar's
  // action slot below 1024, where the board puts "New".
  const primaryAction = createState === "ready" ? templatePicker(newButton) : newButton

  const emptyMessage = isLoading
    ? "Loading automations…"
    : (flows ?? []).length === 0
      ? "No automations yet. Start from a template above; nothing runs until you publish."
      : "No automations match this filter."

  // The counts and New automation belong to the flows section only.
  const summary = active ? (
    <span data-testid="automations-summary">
      {counts.live} live · {counts.draft} draft{counts.draft === 1 ? "" : "s"} ·{" "}
      <span className="font-mono">{formatRunCostUsd(costLast7dUsd)}</span> last 7 days
    </span>
  ) : undefined

  return (
    <Page data-testid="automations-list">
      <PageHead
        data-testid="automations-page-header"
        title="Automations"
        description={active ? summary : sectionHead?.description}
        actions={compact ? undefined : active ? primaryAction : sectionHead?.action}
        phoneAction={compact ? (active ? phoneSlotElement : sectionHead?.phoneAction) : undefined}
      >
        {sectionTabs}
      </PageHead>
      {active && compact && phoneSlot ? createPortal(primaryAction, phoneSlot) : null}
      {active ? (
        <TabsContent value="flows">
          {/* From 1280px the selected automation's card runs beside
              everything under the tabs, as on the board. */}
          <div className={selectedFlow ? "grid grid-cols-[minmax(0,1fr)_344px] items-start gap-6" : undefined}>
            <div className="min-w-0">
          <AutomationsTemplateRow
            disabled={createState !== "ready"}
            disabledReason={createState === "ready" ? null : CREATE_DISABLED_REASON[createState]}
            creatingTemplateId={creatingTemplateId}
            onCreate={(templateId) => void createFromTemplate(templateId)}
            allTemplates={
              createState === "ready" ? (
                <button
                  type="button"
                  data-testid="automations-all-templates"
                  onClick={() => templateState.setTemplatePickerOpen(true)}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-3)] transition-colors hover:text-[var(--text-1)]"
                >
                  All templates
                  <ArrowRight aria-hidden="true" className="size-3" />
                </button>
              ) : null
            }
          />
          <AutomationsFilterBar
            counts={counts}
            search={search}
            onSearchChange={setSearch}
            filter={filter}
            onFilterChange={setFilter}
          />
              <AutomationsTable
                flows={visibleFlows}
                accountLabels={accountLabels}
                actions={rowActions}
                selection={selection}
                emptyMessage={emptyMessage}
              />
            </div>
            {selectedFlow ? (
              <AutomationDetailCard
                flow={selectedFlow}
                accountLabel={accountLabels.get(selectedFlow.installation_id)}
                actions={rowActions}
              />
            ) : null}
          </div>
          <DeleteTemplateDialog
            templateDeleteTarget={templateState.templateDeleteTarget}
            onOpenChange={templateState.setTemplateDeleteTarget}
            deletingTemplate={templateState.deletingTemplate}
            onDelete={() => void deleteSavedTemplate()}
          />
        </TabsContent>
      ) : (
        children
      )}
    </Page>
  )
}
