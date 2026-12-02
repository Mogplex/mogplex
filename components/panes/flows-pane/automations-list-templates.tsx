"use client"

import type { ReactNode } from "react"
import { Plus } from "iconoir-react"
import { cn } from "@/lib/utils"
import type { FlowStarterTemplateId } from "@/lib/flows/templates"

/**
 * The starters the list offers in one click, in the order a new user most
 * likely wants them. Blank stays last so a working graph is the default.
 */
const LIST_TEMPLATES: ReadonlyArray<{
  id: Exclude<FlowStarterTemplateId, "blank">
  title: string
  description: string
}> = [
  { id: "pr-review", title: "PR review", description: "Review every new pull request and post the findings." },
  {
    id: "dependabot-autopilot",
    title: "Dependabot triage",
    description: "Pick up new Dependabot alerts and work out the fix.",
  },
  { id: "issue-triage", title: "Issue triage", description: "Read each new issue and recommend the next step." },
]

/** Trigger, agent, finish: the shape every starter begins with. */
function MiniGraph() {
  return (
    <span aria-hidden="true" className="flex items-center gap-1">
      <span className="h-2 w-[18px] rounded-[2px] bg-muted-foreground/35" />
      <span className="h-px w-2.5 bg-border" />
      <span className="h-2 w-[26px] rounded-[2px] bg-primary" />
      <span className="h-px w-2.5 bg-border" />
      <span className="h-2 w-3.5 rounded-[2px] bg-muted-foreground/35" />
    </span>
  )
}

const CARD_CLASS =
  "flex min-h-[116px] flex-col gap-2 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:border-foreground/25 focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"

/**
 * "Start from a template": one click creates a draft from the starter and
 * opens it in the editor.
 */
export function AutomationsTemplateRow({
  disabled,
  disabledReason,
  creatingTemplateId,
  onCreate,
  allTemplates,
}: {
  disabled: boolean
  disabledReason: string | null
  creatingTemplateId: FlowStarterTemplateId | null
  onCreate: (templateId: FlowStarterTemplateId) => void
  /** The trigger that opens every template, saved ones included. */
  allTemplates: ReactNode
}) {
  return (
    <section aria-labelledby="automation-templates-heading" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h2 id="automation-templates-heading" className="ui-kicker">
          Start from a template
        </h2>
        {allTemplates}
      </div>
      {disabledReason ? <p className="text-xs text-muted-foreground">{disabledReason}</p> : null}
      <div
        data-testid="automations-templates"
        className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
      >
        {LIST_TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="button"
            data-testid={`automations-template-${template.id}`}
            disabled={disabled || creatingTemplateId !== null}
            onClick={() => onCreate(template.id)}
            className={CARD_CLASS}
          >
            <MiniGraph />
            <span className="text-[13.5px] font-semibold text-foreground">{template.title}</span>
            <span className="text-xs leading-[1.45] text-muted-foreground">
              {creatingTemplateId === template.id ? "Creating draft…" : template.description}
            </span>
          </button>
        ))}
        <button
          type="button"
          data-testid="automations-template-blank"
          disabled={disabled || creatingTemplateId !== null}
          onClick={() => onCreate("blank")}
          className={cn(CARD_CLASS, "items-center justify-center border-dashed text-center")}
        >
          <Plus aria-hidden="true" className="size-5 text-muted-foreground" />
          <span className="text-[13.5px] font-semibold text-foreground">Blank canvas</span>
          <span className="text-xs text-muted-foreground">
            {creatingTemplateId === "blank" ? "Creating draft…" : "A trigger and one agent to build on."}
          </span>
        </button>
      </div>
    </section>
  )
}
