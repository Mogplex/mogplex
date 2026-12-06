"use client"
import { useMemo, useRef, useState } from "react"
import useSWR from "swr"
import { mutateJson } from "@/lib/client-fetch"
import { toast } from "@/hooks/use-toast"
import { SkeletonList } from "@/components/skeleton-list"
import { Page as PageIcon, Plus } from "iconoir-react"
import { useAgents } from "@/hooks/use-agents"
import { useIsCompactShell } from "@/hooks/use-mobile"
import { ruleExcerpt, ruleUsageCounts } from "@/lib/agents/rule-text"
import { RULE_EDITOR_HEADING_ID, RuleEditor, type RuleFile, useConfirmRuleDelete } from "./rule-editor"
import { AgentsPageHead } from "@/components/agents/agents-page-head"
import { EmptyState } from "@/components/kit/empty-state"
import { ListRow } from "@/components/kit/list-row"
import { Page } from "@/components/kit/page-head"
import { Panel, PanelBody, PanelHead } from "@/components/kit/panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type FileItem = RuleFile

interface Props {
  /** Compact mode for split-pane usage */
  compact?: boolean
}

const NEW_RULE_BUTTON_ID = "new-rule-button"
const NEW_RULE_PHONE_BUTTON_ID = "new-rule-phone-button"

// Throws on failure so the subnav count hides instead of reading 0.
const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error("Failed to load rules")
  return res.json()
}

export function RulesSection({ compact }: Props) {
  const { data: files = [], mutate, isLoading } = useSWR<FileItem[]>("/api/rules?table=agent_rules", fetcher)
  const [selected, setSelected] = useState<FileItem | null>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const { agents } = useAgents()
  const usage = useMemo(() => ruleUsageCounts(agents), [agents])
  const confirmDelete = useConfirmRuleDelete()
  // The phone chrome's action; memoized per the shell chrome contract.
  const newRuleAction = useMemo(
    () => (
      <Button type="button" size="sm" id={NEW_RULE_PHONE_BUTTON_ID} onClick={() => setShowNew(true)}>
        <Plus aria-hidden="true" />
        New rule
      </Button>
    ),
    []
  )
  const phone = useIsCompactShell()
  const [editing, setEditing] = useState(false)
  const [content, setContent] = useState("")
  const [newName, setNewName] = useState("")
  const [showNew, setShowNew] = useState(false)

  const selectFile = (f: FileItem) => {
    setSelected(f)
    setContent(f.content)
    setEditing(false)
  }

  const saveFile = async () => {
    if (!selected) return
    try {
      await mutateJson("/api/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, table: "agent_rules", content }),
      })
      setSelected({ ...selected, content })
      setEditing(false)
      await mutate()
    } catch (error) {
      toast({ title: "Cannot save rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    }
  }

  // On a phone the list hides once a rule is chosen; take focus to the editor.
  const choose = (id: string) => {
    setChosenId(id)
    if (!window.matchMedia("(width < 64rem)").matches) return
    requestAnimationFrame(() => document.getElementById(RULE_EDITOR_HEADING_ID)?.focus())
  }
  // One create at a time: the form locks while a create is in flight, and the
  // ref guards the gap before that state renders.
  const creatingRef = useRef(false)
  const [creating, setCreating] = useState(false)
  const createFile = async () => {
    if (!newName.trim() || creatingRef.current) return
    creatingRef.current = true
    setCreating(true)
    try {
      const created = await mutateJson("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table: "agent_rules", name: newName.trim(), content: `# ${newName.trim()}\n\n`, type: "rules" }),
      })
      setNewName("")
      setShowNew(false)
      await mutate()
      if (created && typeof created === "object" && "id" in created && typeof created.id === "string") {
        // The form that held focus is gone; take it to the new rule's editor
        // on every viewport.
        setChosenId(created.id)
        requestAnimationFrame(() => document.getElementById(RULE_EDITOR_HEADING_ID)?.focus())
      }
    } catch (error) {
      toast({ title: "Cannot create rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    } finally {
      creatingRef.current = false
      setCreating(false)
    }
  }

  const deleteFile = async (id: string) => {
    try {
      await mutateJson(`/api/rules?id=${id}&table=agent_rules`, { method: "DELETE" })
      if (selected?.id === id) { setSelected(null); setContent("") }
      await mutate()
    } catch (error) {
      toast({ title: "Cannot delete rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
    }
  }

  if (compact) {
    return (
      <div className="flex flex-1 overflow-hidden">
        <div className="w-40 border-r border-border flex flex-col">
          <div className="flex items-center justify-between px-2 py-1 border-b border-border">
            <span className="ui-label">Rules</span>
            <button onClick={() => setShowNew(true)} className="text-accent-blue text-[11px] hover:underline">New</button>
          </div>
          {showNew && (
            <div className="p-2 border-b border-border space-y-1">
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="filename.md" className="w-full px-2 py-1 bg-input border border-border rounded text-[11px] text-foreground" />
              <div className="flex gap-1">
                <button onClick={createFile} disabled={creating} className="flex-1 px-2 py-1 bg-primary text-primary-foreground text-[11px] rounded">Add</button>
                <button onClick={() => setShowNew(false)} disabled={creating} className="px-2 py-1 bg-secondary text-[11px] rounded">Cancel</button>
              </div>
            </div>
          )}
          <div className="flex-1 overflow-auto">
            {isLoading ? <SkeletonList label="Loading rules" className="p-2" rowClassName="h-5" /> : files.length === 0 && <div className="p-2 text-muted-foreground text-[11px]">No rules yet</div>}
            {files.map(f => (
              <div key={f.id} onClick={() => selectFile(f)} className={`flex items-center justify-between px-2 py-1 cursor-pointer hover:bg-secondary group ${selected?.id === f.id ? "bg-secondary text-foreground" : ""}`}>
                <span className="text-[11px] truncate">{f.name}</span>
                <button onClick={async e => { e.stopPropagation(); if (await confirmDelete(f, usage.get(f.id) ?? 0)) void deleteFile(f.id) }} className="text-[11px] text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100">Delete</button>
              </div>
            ))}
          </div>
        </div>
        <div className="flex-1 flex flex-col overflow-hidden">
          {selected ? (
            <>
              <div className="flex items-center justify-between px-2 py-1 border-b border-border">
                <span className="text-foreground text-[11px]">{selected.name}</span>
                <div className="flex gap-2">
                  {editing ? (
                    <>
                      <button onClick={saveFile} className="text-accent-blue text-[11px] hover:underline">Save</button>
                      <button onClick={() => { setContent(selected.content); setEditing(false) }} className="text-muted-foreground text-[11px] hover:underline">Cancel</button>
                    </>
                  ) : (
                    <button onClick={() => setEditing(true)} className="text-accent-blue text-[11px] hover:underline">Edit</button>
                  )}
                </div>
              </div>
              {editing ? (
                <textarea value={content} onChange={e => setContent(e.target.value)} className="flex-1 p-2 bg-card text-foreground text-xs resize-none outline-none" />
              ) : (
                <div className="flex-1 overflow-auto p-2 text-foreground text-xs whitespace-pre-wrap">{content}</div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-[11px]">Select a file or create a new rule</div>
          )}
        </div>
      </div>
    )
  }

  // Full-page layout: 280px list beside the always-editable form. Desktop
  // opens on the first rule; a phone shows the list, then the editor alone.
  const chosen = files.find(f => f.id === chosenId)
  const shown = chosen ?? files[0]
  const backToList = () => {
    const id = chosenId
    setChosenId(null)
    requestAnimationFrame(() => document.getElementById(`rule-row-${id}`)?.focus())
  }
  return (
    <Page data-testid="agent-rules">
      <AgentsPageHead
        phoneAction={newRuleAction}
        actions={
          <Button type="button" id={NEW_RULE_BUTTON_ID} onClick={() => setShowNew(true)}>
            <Plus aria-hidden="true" />
            New rule
          </Button>
        }
      />
      <p className={cn("app-meta my-3", chosen && "max-lg:hidden")}>
        Rules are instructions and constraints inlined into every run of the agents that use them.
      </p>

      {showNew && (
        <Panel className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-1)]">New rule</span>
          <Input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") void createFile() }}
            placeholder="rule-name.md"
            aria-label="Rule name"
            disabled={creating}
            className="min-w-0 flex-1 basis-48"
          />
          <Button type="button" size="sm" disabled={creating} onClick={createFile}>Create</Button>
          <Button type="button" size="sm" variant="ghost" disabled={creating} onClick={() => setShowNew(false)}>Cancel</Button>
        </Panel>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]" data-testid="rules-layout">
        <Panel flush className={cn(chosen && "max-lg:hidden")}>
          <PanelHead meta={isLoading ? undefined : files.length}>Rules</PanelHead>
          <PanelBody>
            {isLoading ? (
              <SkeletonList label="Loading rules" className="p-2" rowClassName="h-11 rounded-lg" />
            ) : files.length === 0 ? (
              <EmptyState
                title="No rules yet."
                text="Create one to get started."
                actions={<Button type="button" variant="secondary" size="sm" onClick={() => setShowNew(true)}>Create a rule</Button>}
              />
            ) : (
              files.map(f => (
                <ListRow
                  key={f.id}
                  id={`rule-row-${f.id}`}
                  tall
                  role="button"
                  tabIndex={0}
                  aria-current={(phone ? chosen : shown)?.id === f.id ? "true" : undefined}
                  className={cn(
                    "cursor-pointer",
                    shown?.id === f.id && "lg:bg-[var(--wash)] lg:shadow-[inset_0_0_0_1px_var(--line)]",
                    chosen?.id === f.id && "bg-[var(--wash)] shadow-[inset_0_0_0_1px_var(--line)]"
                  )}
                  onClick={() => choose(f.id)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(f.id) } }}
                  leading={<PageIcon aria-hidden="true" className="size-3.5 text-[var(--text-4)]" />}
                  title={f.name}
                  description={ruleExcerpt(f.content)}
                />
              ))
            )}
          </PanelBody>
        </Panel>

        {shown ? (
          <div className={cn(chosen ? "max-lg:mt-3" : "max-lg:hidden")}>
            <RuleEditor
              key={shown.id}
              rule={shown}
              usedBy={usage.get(shown.id) ?? 0}
              onSaved={() => mutate()}
              onDeleted={async (id) => {
                const index = files.findIndex(f => f.id === id)
                const next = files[index + 1] ?? files[index - 1]
                // Desktop reopens on the adjacent rule; a phone returns to the list.
                if (chosenId === id || !phone) setChosenId(phone ? null : (next?.id ?? null))
                await mutate()
                // Keep the keyboard's place: the next rule (its row on a
                // phone, the reopened editor on desktop), or New rule when none is left.
                requestAnimationFrame(() => {
                  const target = !next ? (phone ? NEW_RULE_PHONE_BUTTON_ID : NEW_RULE_BUTTON_ID) : phone ? `rule-row-${next.id}` : RULE_EDITOR_HEADING_ID
                  document.getElementById(target)?.focus()
                })
              }}
              onBack={backToList}
            />
          </div>
        ) : null}
      </div>
    </Page>
  )
}
