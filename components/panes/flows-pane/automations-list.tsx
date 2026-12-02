"use client"

import { useCallback, useMemo, useState, type SetStateAction } from "react"
import { useParams, useRouter } from "next/navigation"
import useSWR from "swr"
import { useActiveTeamId } from "@/components/active-scope-provider"
import {
  automationListCounts,
  filterAutomations,
  type AutomationListFilter,
} from "@/lib/flows/automation-list"
import type { FlowStarterTemplateId } from "@/lib/flows/templates"
import { buildAutomationEditorHref } from "@/lib/automations-route"
import { scopedHref } from "@/lib/scoped-href"
import type { Flow } from "@/lib/types"
import {
  AutomationPrimaryAction,
  AutomationsPageHeader,
  type AutomationCreateState,
} from "./automations-page-chrome"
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
 * The Automations list: counts, search and filter, one-click templates, and
 * the table of automations. Creating or opening one goes to its editor.
 */
export function AutomationsList() {
  const router = useRouter()
  const { scope } = useParams<{ scope: string }>()
  const activeTeamId = useActiveTeamId()
  const { data: flows, mutate: mutateFlows, isLoading } = useSWR<Flow[]>("/api/flows", fetcher)
  const { data: installations } = useSWR<Installation[]>("/api/github/installations", fetcher)
  const [filter, setFilter] = useState<AutomationListFilter>("all")
  const [search, setSearch] = useState("")
  const [creatingTemplateId, setCreatingTemplateId] = useState<FlowStarterTemplateId | null>(null)

  const editorHref = useCallback(
    (flowId: string, tab?: "runs") => buildAutomationEditorHref(scope, flowId, { tab }),
    [scope],
  )
  const openEditor = useCallback((flowId: string) => router.push(editorHref(flowId)), [editorHref, router])
  // Creating selects the new automation; on this page that means opening it.
  const selectCreatedFlow = useCallback(
    (action: SetStateAction<string | null>) => {
      const flowId = typeof action === "function" ? action(null) : action
      if (flowId) openEditor(flowId)
    },
    [openEditor],
  )

  const browse = useFlowCreateBrowseState({ installations })
  const templateState = useFlowTemplateState()
  const templatePages = useFlowTemplatePages(activeTeamId)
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
  const primaryAction =
    createState === "ready" ? (
      templatePicker(
        <AutomationPrimaryAction createState={createState} connectionsHref={connectionsHref} testId="automations-new" />,
      )
    ) : (
      <AutomationPrimaryAction createState={createState} connectionsHref={connectionsHref} testId="automations-new" />
    )

  const emptyMessage = isLoading
    ? "Loading automations…"
    : (flows ?? []).length === 0
      ? "No automations yet. Start from a template above; nothing runs until you publish."
      : "No automations match this filter."

  return (
    <div data-testid="automations-list" className="flex h-full min-h-0 flex-col overflow-y-auto bg-background font-sans">
      <div className="flex flex-col gap-[18px] px-6 pt-5">
        <AutomationsPageHeader
          counts={counts}
          costLast7dUsd={costLast7dUsd}
          search={search}
          onSearchChange={setSearch}
          filter={filter}
          onFilterChange={setFilter}
          primaryAction={primaryAction}
        />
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
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                All templates →
              </button>
            ) : null
          }
        />
      </div>
      <div className="px-6 pt-[18px] pb-6">
        <AutomationsTable
          flows={visibleFlows}
          accountLabels={accountLabels}
          actions={{
            editorHref,
            onOpen: openEditor,
            onDuplicate: (flow) => void duplicateFlow(flow),
            onDelete: (flow) => void deleteFlow(flow),
          }}
          emptyMessage={emptyMessage}
        />
      </div>
      <DeleteTemplateDialog
        templateDeleteTarget={templateState.templateDeleteTarget}
        onOpenChange={templateState.setTemplateDeleteTarget}
        deletingTemplate={templateState.deletingTemplate}
        onDelete={() => void deleteSavedTemplate()}
      />
    </div>
  )
}
