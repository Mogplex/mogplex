"use client"

import { Fragment, useState, useMemo, useCallback } from "react"
import useSWR from "swr"
import { Plus } from "iconoir-react"
import { useActionDialog } from "@/components/action-dialog-provider"
import { Field } from "@/components/kit/controls"
import { PageHead } from "@/components/kit/page-head"
import { SettingsCard, SettingsForm, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import { SettingsStatus } from "@/components/settings/settings-status"
import { Button } from "@/components/ui/button"
import { fetchJsonObject } from "@/lib/client-fetch"
import { PROVIDER_META, type VerifyResult } from "./settings-types"

type ApiKeyEntry = {
  provider: string
  created_at: string
  /** Prefix and last four (`sk-ant-…4f2a`), never the key. */
  hint?: string | null
}

type ApiKeysData = {
  keys: ApiKeyEntry[]
}

const PROVIDERS = Object.entries(PROVIDER_META)

function formatAdded(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value))
}

function verifySummary(result: VerifyResult) {
  const state = result.key_valid ? "valid" : result.key_valid === false ? "invalid" : "not checked"
  const detail = result.harness && result.package
    ? `Harness: ${result.harness} (${result.package})`
    : `Service: ${result.service}`
  return { state, detail }
}

export function ApiKeysSection({ platformAiEnabled }: { platformAiEnabled: boolean | null }) {
  const { confirmAction } = useActionDialog()
  const { data, mutate } = useSWR<ApiKeysData>(
    "/api/settings/keys",
    (url: string) => fetchJsonObject<ApiKeysData>(url, "Failed to load API keys"),
  )
  const keys = data?.keys || []
  const [editing, setEditing] = useState<string | null>(null)
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState<string | null>(null)
  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyResult>>({})

  const handleVerify = useCallback(async (provider: string) => {
    setVerifying(provider)
    setKeyError(null)
    try {
      const res = await fetch("/api/settings/keys/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      })
      const result = await res.json()
      if (!res.ok) {
        setKeyError(result.error || "Verification failed")
      } else {
        setVerifyResults((prev) => ({ ...prev, [provider]: result }))
      }
    } catch {
      setKeyError("Network error during verification")
    } finally {
      setVerifying(null)
    }
  }, [])

  const configuredProviders = useMemo(() => new Set((data?.keys || []).map((k) => k.provider)), [data?.keys])
  const configuredCount = PROVIDERS.filter(([provider]) => configuredProviders.has(provider)).length

  const handleSave = useCallback(async (provider: string) => {
    const key = inputs[provider]?.trim()
    if (!key) return
    setSaving(provider)
    setKeyError(null)
    const res = await fetch("/api/settings/keys", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, key }),
    })
    if (!res.ok) {
      const resData = await res.json().catch(() => ({}))
      setKeyError(resData.error || "Failed to save key")
      setSaving(null)
      return
    }
    setInputs((p) => ({ ...p, [provider]: "" }))
    setEditing(null)
    setSaving(null)
    await mutate()
  }, [inputs, mutate])

  const handleDelete = useCallback(async (provider: string, label: string) => {
    if (
      !(await confirmAction({
        title: `Remove the ${label} key?`,
        description: "Work that used this key falls back to the platform or a team key, when one is available.",
        actionLabel: "Remove key",
      }))
    )
      return
    setSaving(provider)
    setKeyError(null)
    const res = await fetch("/api/settings/keys", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    })
    if (!res.ok) {
      const resData = await res.json().catch(() => ({}))
      setKeyError(resData.error || "Failed to delete key")
    }
    setSaving(null)
    await mutate()
  }, [confirmAction, mutate])

  const dismissVerifyResult = useCallback((provider: string) => {
    setVerifyResults((prev) => {
      const next = { ...prev }
      delete next[provider]
      return next
    })
  }, [])

  return (
    <>
      <PageHead
        title="Provider Keys"
        description="Encrypted provider and AI Gateway keys used for model execution and CLI harnesses."
      />
      <SettingsSection
        title="Keys"
        description="Your keys run your personal work. Inside a team, its shared keys are used first."
        meta={`${configuredCount} of ${PROVIDERS.length} set`}
      >
        {platformAiEnabled === false && (
          <SettingsNote lead={<SettingsStatus tone="info" />}>
            Platform AI is not enabled for this account. Add your own AI Gateway, OpenAI, Anthropic, or OpenRouter key to use reviews, edits, and CLI harnesses.
          </SettingsNote>
        )}
        {keyError && (
          <SettingsNote
            tone="bad"
            role="alert"
            lead={<SettingsStatus tone="bad" />}
            actions={<Button type="button" variant="ghost" size="sm" onClick={() => setKeyError(null)}>Dismiss</Button>}
          >
            {keyError}
          </SettingsNote>
        )}
        <SettingsCard>
          {PROVIDERS.map(([provider, meta]) => {
            const isConfigured = configuredProviders.has(provider)
            const keyEntry = keys.find((k) => k.provider === provider)
            const isSaving = saving === provider
            const result = verifyResults[provider]
            const open = editing === provider
            return (
              <Fragment key={provider}>
                <SettingsRow
                  stack
                  lead={<SettingsStatus tone={isConfigured ? "ok" : "empty"} />}
                  label={meta.label}
                  description={
                    isConfigured ? (
                      <>
                        {meta.description}
                        {keyEntry?.hint && <> · <span className="font-mono">{keyEntry.hint}</span></>}
                        {keyEntry && ` · Added ${formatAdded(keyEntry.created_at)}`}
                      </>
                    ) : (
                      `${meta.description} · Not configured`
                    )
                  }
                  end={
                    isConfigured ? (
                      <>
                        <Button type="button" variant="ghost" size="sm" disabled={verifying === provider} onClick={() => void handleVerify(provider)}>
                          {verifying === provider ? "Checking..." : "Verify"}
                        </Button>
                        <Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setEditing(open ? null : provider)}>
                          Replace
                        </Button>
                        <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={() => void handleDelete(provider, meta.label)}>
                          {isSaving ? "..." : "Remove"}
                        </Button>
                      </>
                    ) : (
                      <Button type="button" variant="secondary" size="sm" aria-expanded={open} onClick={() => setEditing(open ? null : provider)}>
                        <Plus aria-hidden="true" />
                        Add key
                      </Button>
                    )
                  }
                />
                {open && (
                  <SettingsForm attach>
                    <Field label={`${meta.label} API key`} help="Stored encrypted. The key is never shown again.">
                      <input
                        type="password"
                        autoFocus
                        autoComplete="off"
                        className="app-input w-full font-mono"
                        value={inputs[provider] || ""}
                        placeholder={meta.placeholder}
                        onChange={(e) => setInputs((p) => ({ ...p, [provider]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleSave(provider)
                        }}
                      />
                    </Field>
                    <span className="app-set-form-actions">
                      <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                      <Button type="button" disabled={isSaving || !inputs[provider]?.trim()} onClick={() => void handleSave(provider)}>
                        {isSaving ? "Saving…" : "Save key"}
                      </Button>
                    </span>
                  </SettingsForm>
                )}
                {result && (
                  <div className="app-set-attach">
                    <SettingsNote
                      role="status"
                      lead={<SettingsStatus tone={result.key_valid ? "ok" : result.key_valid === false ? "bad" : "neutral"} />}
                      actions={<Button type="button" variant="ghost" size="sm" onClick={() => dismissVerifyResult(provider)}>Dismiss</Button>}
                    >
                      <b>API key {verifySummary(result).state}.</b>
                      {result.key_error ? ` ${result.key_error}` : ""} {verifySummary(result).detail}
                    </SettingsNote>
                  </div>
                )}
              </Fragment>
            )
          })}
        </SettingsCard>
      </SettingsSection>
    </>
  )
}
