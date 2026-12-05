"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { SectionLabel } from "@/components/kit/controls"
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
function MiniGraph({ nodes = 3 }: { nodes?: 2 | 3 }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 56 12"
      className="mb-2 h-3 w-14 fill-none stroke-[var(--text-4)] [stroke-width:1]"
    >
      <rect x=".5" y="2.5" width="11" height="7" rx="2" />
      <rect x="22.5" y="2.5" width="11" height="7" rx="2" />
      {nodes === 3 ? <rect x="44.5" y="2.5" width="11" height="7" rx="2" /> : null}
      <path d={nodes === 3 ? "M12 6h10M34 6h10" : "M12 6h10"} />
    </svg>
  )
}

const CARD_CLASS =
  "flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--card-bg)] p-3 text-left shadow-[0_0_0_1px_var(--line)] transition-colors hover:bg-[var(--wash)] focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"

/**
 * "Start from a template": one click creates a draft from the starter and
 * opens it in the editor. Four cards across, two on a phone.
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
    <section aria-labelledby="automation-templates-heading" className="pt-2">
      <SectionLabel meta={allTemplates}>
        <h2 id="automation-templates-heading" className="m-0 text-xs font-normal">
          Start from a template
        </h2>
      </SectionLabel>
      {disabledReason ? <p className="app-meta mb-2">{disabledReason}</p> : null}
      <div
        data-testid="automations-templates"
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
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
            <span className="font-medium text-[var(--text-1)]">{template.title}</span>
            <span className="text-xs text-[var(--text-3)]">
              {creatingTemplateId === template.id ? "Creating draft…" : template.description}
            </span>
          </button>
        ))}
        <button
          type="button"
          data-testid="automations-template-blank"
          disabled={disabled || creatingTemplateId !== null}
          onClick={() => onCreate("blank")}
          className={cn(
            CARD_CLASS,
            "bg-transparent shadow-none outline-1 outline-dashed -outline-offset-1 outline-[var(--line)] focus-visible:outline-solid"
          )}
        >
          <MiniGraph nodes={2} />
          <span className="font-medium text-[var(--text-1)]">Blank canvas</span>
          <span className="text-xs text-[var(--text-3)]">
            {creatingTemplateId === "blank" ? "Creating draft…" : "A trigger and one agent to build on."}
          </span>
        </button>
      </div>
    </section>
  )
}
