"use client"

import { useState } from "react"
import { NavArrowLeft } from "iconoir-react"
import { useActionDialog } from "@/components/action-dialog-provider"
import { Field } from "@/components/kit/controls"
import { Panel, PanelHead } from "@/components/kit/panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/hooks/use-toast"
import { ruleUsageLabel } from "@/lib/agents/rule-text"
import { mutateJson } from "@/lib/client-fetch"

export type RuleFile = { id: string; name: string; content: string; type: string }

const FOOT_BUTTON = "max-lg:h-10 max-lg:flex-1"

/** Heading of the open editor; the phone list moves focus here. */
export const RULE_EDITOR_HEADING_ID = "rule-editor-heading"

/** Asks before a rule is deleted, naming how many agents lose it. */
export function useConfirmRuleDelete() {
  const { confirmAction } = useActionDialog()
  return (rule: { name: string }, usedBy: number) =>
    confirmAction({
      title: `Delete ${rule.name}?`,
      description:
        usedBy > 0
          ? `${usedBy === 1 ? "One agent uses" : `${usedBy} agents use`} this rule and will run without it from their next run. This cannot be undone.`
          : "This cannot be undone.",
      actionLabel: "Delete rule",
    })
}

/**
 * The always-editable rule form: title and markdown body, with Delete (after a
 * confirm) on the left of the footer and Cancel / Save on the right. Mount it
 * with `key={rule.id}` so switching rules starts a fresh draft.
 */
export function RuleEditor({
  rule,
  usedBy,
  onSaved,
  onDeleted,
  onBack,
}: {
  rule: RuleFile
  usedBy: number
  onSaved: (rule: RuleFile) => Promise<unknown> | void
  onDeleted: (id: string) => Promise<unknown> | void
  /** Phone only: return to the list. */
  onBack: () => void
}) {
  const confirmDelete = useConfirmRuleDelete()
  const [name, setName] = useState(rule.name)
  const [content, setContent] = useState(rule.content)
  const [busy, setBusy] = useState(false)
  const dirty = name !== rule.name || content !== rule.content

  const save = async () => {
    const title = name.trim()
    if (!title) {
      toast({ title: "Cannot save rule", description: "The rule needs a title.", variant: "destructive" })
      return
    }
    setBusy(true)
    try {
      await mutateJson("/api/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: rule.id, table: "agent_rules", name: title, content }),
      })
      await onSaved({ ...rule, name: title, content })
      setName(title)
    } catch (error) {
      toast({ title: "Cannot save rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const cancel = () => {
    setName(rule.name)
    setContent(rule.content)
  }

  const remove = async () => {
    const confirmed = await confirmDelete(rule, usedBy)
    if (!confirmed) return
    setBusy(true)
    try {
      await mutateJson(`/api/rules?id=${encodeURIComponent(rule.id)}&table=agent_rules`, { method: "DELETE" })
      await onDeleted(rule.id)
    } catch (error) {
      toast({ title: "Cannot delete rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel flush className="flex flex-col" data-testid="rule-editor">
      <PanelHead meta={<span className="max-lg:hidden">{ruleUsageLabel(usedBy)}</span>} className="max-lg:pl-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to rules" className="rounded-md lg:hidden" onClick={onBack}>
          <NavArrowLeft aria-hidden="true" />
        </Button>
        <h2 id={RULE_EDITOR_HEADING_ID} tabIndex={-1} className="min-w-0 truncate font-medium outline-none">{rule.name}</h2>
      </PanelHead>
      <div className="flex flex-1 flex-col gap-3.5 p-4">
        <p className="app-meta lg:hidden">{ruleUsageLabel(usedBy)}</p>
        <Field label="Title">
          <Input value={name} onChange={(event) => setName(event.target.value)} className="font-mono" spellCheck={false} disabled={busy} />
        </Field>
        <Field label="Body" help="Markdown. Inlined as written; keep it short enough to read every run.">
          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            spellCheck={false}
            disabled={busy}
            className="min-h-[360px] font-mono text-xs leading-[1.6]"
          />
        </Field>
      </div>
      <div className="flex items-center gap-2 border-t border-[var(--line)] px-4 py-3">
        <Button type="button" variant="ghost" size="sm" className={`lg:-ml-1.5 ${FOOT_BUTTON}`} disabled={busy} onClick={remove}>
          Delete
        </Button>
        <span className="flex-1 max-lg:hidden" />
        <Button type="button" variant="secondary" size="sm" className={FOOT_BUTTON} disabled={busy || !dirty} onClick={cancel}>
          Cancel
        </Button>
        <Button type="button" size="sm" className={FOOT_BUTTON} disabled={busy || !dirty} onClick={save}>
          Save
        </Button>
      </div>
    </Panel>
  )
}
