"use client"
import { useState } from "react"
import useSWR from "swr"
import { mutateJson } from "@/lib/client-fetch"
import { toast } from "@/hooks/use-toast"
import { SkeletonList } from "@/components/skeleton-list"
import { Plus, Trash } from "iconoir-react"
import { AgentsPageHead } from "@/components/agents/agents-page-head"
import { EmptyState } from "@/components/kit/empty-state"
import { ListRow } from "@/components/kit/list-row"
import { Page } from "@/components/kit/page-head"
import { Panel, PanelBody, PanelHead } from "@/components/kit/panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

type FileItem = { id: string; name: string; content: string; type: string }

interface Props {
  /** Compact mode for split-pane usage */
  compact?: boolean
}

const fetcher = (url: string) => fetch(url).then(res => res.ok ? res.json() : [])

export function RulesSection({ compact }: Props) {
  const { data: files = [], mutate, isLoading } = useSWR<FileItem[]>("/api/rules?table=agent_rules", fetcher)
  const [selected, setSelected] = useState<FileItem | null>(null)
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

  const createFile = async () => {
    if (!newName.trim()) return
    try {
      await mutateJson("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table: "agent_rules", name: newName.trim(), content: `# ${newName.trim()}\n\n`, type: "rules" }),
      })
      setNewName("")
      setShowNew(false)
      await mutate()
    } catch (error) {
      toast({ title: "Cannot create rule", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" })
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
                <button onClick={createFile} className="flex-1 px-2 py-1 bg-primary text-primary-foreground text-[11px] rounded">Add</button>
                <button onClick={() => setShowNew(false)} className="px-2 py-1 bg-secondary text-[11px] rounded">Cancel</button>
              </div>
            </div>
          )}
          <div className="flex-1 overflow-auto">
            {isLoading ? <SkeletonList label="Loading rules" className="p-2" rowClassName="h-5" /> : files.length === 0 && <div className="p-2 text-muted-foreground text-[11px]">No rules yet</div>}
            {files.map(f => (
              <div key={f.id} onClick={() => selectFile(f)} className={`flex items-center justify-between px-2 py-1 cursor-pointer hover:bg-secondary group ${selected?.id === f.id ? "bg-secondary text-foreground" : ""}`}>
                <span className="text-[11px] truncate">{f.name}</span>
                <button onClick={e => { e.stopPropagation(); deleteFile(f.id) }} className="text-[11px] text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100">Delete</button>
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

  // Full-page layout: 280px list panel beside the editor; stacked below 1024.
  const cancelEdit = () => { setContent(selected?.content ?? ""); setEditing(false) }
  return (
    <Page data-testid="agent-rules">
      <AgentsPageHead
        keepActions
        actions={
          <Button type="button" onClick={() => setShowNew(true)}>
            <Plus aria-hidden="true" />
            New Rule
          </Button>
        }
      />
      <p className="app-meta mb-3">
        Global: applies to every space unless excluded in that space&apos;s settings.
        {isLoading ? " " : ` ${files.length} rule${files.length === 1 ? "" : "s"}. `}Rules provide instructions and constraints for your agents.
      </p>

      {showNew && (
        <Panel className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-1)]">New Rule</span>
          <Input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") void createFile() }}
            placeholder="rule-name.md"
            aria-label="Rule name"
            className="min-w-0 flex-1 basis-48"
          />
          <Button type="button" size="sm" onClick={createFile}>Create</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowNew(false)}>Cancel</Button>
        </Panel>
      )}

      <div className="grid gap-3 lg:grid-cols-[280px_minmax(0,1fr)]" data-testid="rules-layout">
        <Panel flush className="self-start">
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
                  tall
                  role="button"
                  tabIndex={0}
                  aria-current={selected?.id === f.id ? "true" : undefined}
                  className={cn("cursor-pointer", selected?.id === f.id && "bg-[var(--wash)]")}
                  onClick={() => selectFile(f)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectFile(f) } }}
                  title={f.name}
                  description={f.content.slice(0, 100)}
                  meta={
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete" className="rounded-md" onClick={e => { e.stopPropagation(); deleteFile(f.id) }}>
                      <Trash aria-hidden="true" />
                    </Button>
                  }
                />
              ))
            )}
          </PanelBody>
        </Panel>

        <Panel flush className="min-h-[320px]">
          {selected ? (
            <>
              <PanelHead
                meta={
                  <span className="flex items-center gap-1">
                    {editing ? (
                      <>
                        <Button type="button" size="sm" onClick={saveFile}>Save</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={cancelEdit}>Cancel</Button>
                      </>
                    ) : (
                      <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
                    )}
                  </span>
                }
              >
                <span className="font-mono text-xs">{selected.name}</span>
              </PanelHead>
              {editing ? (
                <Textarea
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  aria-label="Rule content"
                  className="min-h-[280px] rounded-none border-0 bg-transparent px-4 py-3 font-mono text-xs shadow-none focus-visible:ring-0"
                />
              ) : (
                <pre className="m-0 whitespace-pre-wrap px-4 py-3 font-sans text-xs leading-5 text-[var(--text-1)]">{content}</pre>
              )}
            </>
          ) : (
            <EmptyState title="Select a rule" text="Pick a rule to read or edit it." />
          )}
        </Panel>
      </div>
    </Page>
  )
}
