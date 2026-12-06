"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, NavArrowDown } from "iconoir-react"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { isCurrentControlSandbox } from "@/lib/control/sandbox-presentation"
import { Button } from "@/components/ui/button"
import { SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import { SettingsStatus } from "@/components/settings/settings-status"
import { fetchJsonObject } from "@/lib/client-fetch"
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request"
import type { SandboxListRecord } from "@/lib/sandbox/collection/_lib/types"

type SigningSandbox = Pick<SandboxListRecord, "id" | "working_branch" | "root_directory" | "runtime_summary" | "repo">

function sandboxLabel(sandbox: SigningSandbox) {
  const status = sandbox.runtime_summary.status
  return [sandbox.repo?.full_name || "Repository unavailable", sandbox.working_branch || "default branch", sandbox.root_directory, status.charAt(0).toUpperCase() + status.slice(1)].filter(Boolean).join(" · ")
}
type SandboxOption = { id: string; label: string }

function SandboxPicker({ options, selected, disabled, onSelect }: {
  options: SandboxOption[]; selected: string; disabled: boolean; onSelect: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selectedOption = options.find(option => option.id === selected)
  return <Popover open={open && !disabled} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button id="signing-sandbox" type="button" variant="outline" role="combobox" aria-label="Sandbox to check" aria-describedby="signing-sandbox-value" aria-expanded={open && !disabled} disabled={disabled} className="h-auto min-h-8 w-full min-w-0 justify-between gap-2 rounded-lg text-left text-[13px]">
        <span id="signing-sandbox-value" className="min-w-0 whitespace-normal break-words">{selectedOption?.label ?? "Choose a sandbox"}</span>
        <NavArrowDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </PopoverTrigger>
    <PopoverContent aria-label="Sandbox choices" align="start" collisionPadding={16} className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-32px)] p-0">
      <Command label="Search sandboxes" filter={(_value, search, keywords) => {
        const text = keywords?.join(" ").toLowerCase() ?? ""
        return search.trim().toLowerCase().split(/\s+/).every(term => text.includes(term)) ? 1 : 0
      }}>
        <CommandInput aria-label="Search sandboxes" placeholder="Search by repository or branch…" className="text-base lg:text-sm" />
        <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)-48px))] overscroll-contain">
          <CommandEmpty>No sandboxes match your search.</CommandEmpty>
          <CommandGroup>
            {options.map(option => <CommandItem key={option.id} value={option.id} keywords={[option.label]} aria-label={option.label}
              onSelect={() => { onSelect(option.id); setOpen(false) }}>
              <span className="min-w-0 flex-1 break-words">{option.label}</span>
              {selected === option.id && <Check aria-hidden className="size-4 shrink-0" />}
            </CommandItem>)}
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}

type Verification = { status: string; message: string; fingerprint?: string; checkedAt?: string }

export function WorkspaceSigningCheck({ fingerprint }: { fingerprint: string | null }) {
  const [choosing, setChoosing] = useState(false)
  const [selected, setSelected] = useState("")
  const [selectionUnavailable, setSelectionUnavailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Verification | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { data, error: loadError, mutate } = useSWR(choosing ? "/api/sandbox" : null,
    url => fetchJsonObject<{ sandboxes: SigningSandbox[] }>(url, "Could not load sandboxes", { headers: getActiveTeamRequestHeaders() }))

  const currentSandboxes = data?.sandboxes.filter(isCurrentControlSandbox) ?? []
  const options = currentSandboxes.map(sandbox => ({ id: sandbox.id, label: sandboxLabel(sandbox) }))
  const labelCounts = new Map<string, number>()
  for (const option of options) labelCounts.set(option.label, (labelCounts.get(option.label) ?? 0) + 1)

  const selectedSandbox = currentSandboxes.find(sandbox => sandbox.id === selected)
  const visibleResult = selectedSandbox ? result : null
  // Forget unavailable selections so recovery cannot revive an old receipt.
  if (data && selected && !selectedSandbox) {
    setSelected("")
    setSelectionUnavailable(true)
    setResult(null)
    setError(null)
  }

  async function verify() {
    if (!selectedSandbox) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const value = await fetchJsonObject<Verification>(`/api/sandbox/${selectedSandbox.id}/commit-signing`, "Could not verify sandbox signing. Try again.", { method: "POST", headers: getActiveTeamRequestHeaders() })
      if (value.status === "verified" && value.fingerprint !== fingerprint) throw new Error("The saved key changed. Reload signing settings and try again.")
      setResult(value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not verify sandbox signing. Try again.")
    } finally { setBusy(false) }
  }

  const verified = visibleResult?.status === "verified"
  return (
    <SettingsSection
      title="Sandbox signing"
      description="A sandbox is the environment where Git runs for a repository. Verify its signing setup with a temporary commit; your repository stays unchanged."
    >
      <SettingsCard>
        <SettingsRow
          lead={<SettingsStatus tone={verified ? "ok" : "empty"} />}
          label={verified ? "Verified in the selected sandbox" : "Not verified in a sandbox"}
          description={verified ? "The selected sandbox signed a test commit with the saved key." : "Pick a sandbox and run a test commit to confirm signing works there."}
          end={!choosing ? <Button variant="secondary" size="sm" onClick={() => setChoosing(true)}>Verify signing</Button> : undefined}
        />
        {choosing && <div className="app-set-attach flex flex-col gap-3">
          {selectionUnavailable && <p role="status" className="app-set-row-desc m-0">Your selected sandbox is no longer available. {busy ? "Waiting for the current check to finish." : "Choose another to verify."}</p>}
          {loadError ? <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />} actions={<Button variant="secondary" size="sm" onClick={() => void mutate()}>Try again</Button>}>Could not load sandboxes.</SettingsNote>
            : !data ? <p role="status" className="app-set-row-desc m-0">Loading sandboxes…</p>
            : currentSandboxes.length === 0 ? <p className="app-set-row-desc m-0">No available sandboxes. Launch a sandbox from a repository to verify signing.</p>
            : <>
              <label className="app-field-label" htmlFor="signing-sandbox">Sandbox to check</label>
              <SandboxPicker options={options.map(option => ({ ...option, label: option.label + (labelCounts.get(option.label)! > 1 ? ` · ${option.id.slice(0, 8)}` : "") }))} selected={selectedSandbox?.id ?? ""} disabled={busy}
                onSelect={id => { setSelected(id); setSelectionUnavailable(false); setResult(null); setError(null) }} />
              <div className="flex justify-end">
                <Button variant="secondary" size="sm" disabled={!selectedSandbox || busy} onClick={() => void verify()}>{busy ? "Verifying…" : "Verify selected sandbox"}</Button>
              </div>
            </>}
          {visibleResult && <SettingsNote role="status" lead={<SettingsStatus tone={verified ? "ok" : "warn"} />}>{visibleResult.message}{visibleResult.checkedAt && <span className="app-set-row-desc mt-1 block">Checked {new Date(visibleResult.checkedAt).toLocaleString()}. Recheck after changing sandbox settings.</span>}</SettingsNote>}
          {error && selectedSandbox && <SettingsNote role="alert" tone="bad" lead={<SettingsStatus tone="bad" />}>{error}</SettingsNote>}
        </div>}
      </SettingsCard>
    </SettingsSection>
  )
}
