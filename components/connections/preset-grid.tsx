"use client"

import { useState, useRef, useCallback } from "react"
import type { Connection } from "@/lib/types"
import {
  CONNECTION_PRESETS,
  getConnectionPresetAuthorizationDescription,
  getStdioConnectionPresetDescription,
} from "@/lib/connections/presets"
import type { ConnectionPreset } from "@/lib/connections/presets"
import type { PresetConnectionState } from "@/lib/connections/presentation"
import { Plus } from "iconoir-react"
import { StatusIcon } from "@/components/kit/status-icon"
import { getPresetIcon } from "@/components/settings/preset-icons"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/ui/password-input"
import { cn } from "@/lib/utils"
import { scrollToConnectionRow } from "./connection-form"

/** 28px secret field inside a preset card. */
const FIELD_CLASS = "h-7 rounded-lg bg-[var(--wash)] shadow-none focus-visible:shadow-[inset_0_0_0_1px_var(--text-4)] lg:h-7"

type PresetStatus = {
  presetId: string
  type: "success" | "error" | "testing"
  message: string
}

type PresetGridProps = {
  presetStates: Record<string, PresetConnectionState>
  configuredPresetIds: Set<string>
  loading: boolean
  mutateConnections: () => Promise<unknown>
  initiateOAuth: (connection: Pick<Connection, "id" | "source_preset">) => void
}

/**
 * Quick-add cards for the preset services: three across from 1280, two
 * below (an odd last card spans both columns). A card shows its connection
 * state once configured; otherwise "+ Add" (just the plus below 1024) opens
 * the credential form inside the card.
 */
export function PresetGrid({
  presetStates,
  configuredPresetIds,
  loading,
  mutateConnections,
  initiateOAuth,
}: PresetGridProps) {
  const [activePreset, setActivePreset] = useState<ConnectionPreset | null>(null)
  const [presetCredentials, setPresetCredentials] = useState<Record<string, string>>({})
  const [presetMcpUrl, setPresetMcpUrl] = useState("")
  const [presetSaving, setPresetSaving] = useState(false)
  const presetSavingRef = useRef(false)
  const [presetStatus, setPresetStatus] = useState<PresetStatus | null>(null)

  const addPresetConnection = useCallback(async (preset: ConnectionPreset) => {
    if (presetSavingRef.current) return
    const requiresCredential = preset.auth_fields.length > 0
    if (preset.mcp_url_field && !presetMcpUrl.trim()) return
    const trimmedCredentials: Record<string, string> = {}
    for (const field of preset.auth_fields) {
      trimmedCredentials[field.key] = (presetCredentials[field.key] ?? "").trim()
    }
    if (requiresCredential && preset.auth_fields.some(f => !trimmedCredentials[f.key])) return
    if (preset.auth_fields.length > 1) {
      setPresetStatus({
        presetId: preset.id,
        type: "error",
        message: "Multi-field credentials are not supported yet.",
      })
      return
    }
    const credentialsPayload = requiresCredential
      ? trimmedCredentials[preset.auth_fields[0].key]
      : undefined
    presetSavingRef.current = true
    setPresetSaving(true)
    setPresetStatus(null)
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: preset.name,
          type: "mcp_server",
          mcp_url: preset.mcp_url_field ? presetMcpUrl.trim() : preset.mcp_url,
          mcp_transport: preset.mcp_transport,
          auth_type: preset.auth_type,
          ...(credentialsPayload !== undefined ? { credentials: credentialsPayload } : {}),
          description: preset.description,
          source_preset: preset.id,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as {
          error?: string
          connection?: Connection
        }
        if (res.status === 409) {
          await mutateConnections()
          if (preset.auth_type === "oauth" && data.connection?.id) {
            initiateOAuth(data.connection)
            return
          }
          setActivePreset(null)
          setPresetCredentials({})
          setPresetMcpUrl("")
          setPresetStatus({
            presetId: preset.id,
            type: "success",
            message: data.error || "Already connected",
          })
          scrollToConnectionRow(data.connection?.id)
          return
        }
        setPresetStatus({ presetId: preset.id, type: "error", message: data.error || "Failed to create connection" })
        return
      }
      const { connection } = await res.json() as { connection?: Connection }
      setActivePreset(null)
      setPresetCredentials({})
      setPresetMcpUrl("")
      await mutateConnections()

      if (preset.auth_type === "oauth" && connection?.id) {
        initiateOAuth(connection)
        return
      }

      if (connection?.id) {
        setPresetStatus({ presetId: preset.id, type: "testing", message: "Testing..." })
        const testRes = await fetch(`/api/connections/${connection.id}/test`, { method: "POST" })
        const testData = await testRes.json().catch(() => ({})) as {
          healthy?: boolean
          toolCount?: number
          error?: string
        }
        await mutateConnections()
        setPresetStatus({
          presetId: preset.id,
          type: testRes.ok && testData.healthy ? "success" : "error",
          message: testData.healthy
            ? `Connected${testData.toolCount != null ? ` · ${testData.toolCount} tools` : ""}`
            : testData.error || "Connection test failed",
        })
      } else {
        setPresetStatus({ presetId: preset.id, type: "success", message: "Created" })
      }
    } catch {
      setPresetStatus({ presetId: preset.id, type: "error", message: "Network error" })
    } finally {
      presetSavingRef.current = false
      setPresetSaving(false)
    }
  }, [presetMcpUrl, presetCredentials, mutateConnections, initiateOAuth])

  return (
    <div data-testid="connections-presets" className="grid grid-cols-2 gap-2 xl:grid-cols-3 max-xl:[&>*:last-child:nth-child(odd)]:col-span-full">
      {CONNECTION_PRESETS.map(preset => {
        const presetState = presetStates[preset.id]
        const isConfigured = configuredPresetIds.has(preset.id)
        const isActive = activePreset?.id === preset.id
        const status = presetStatus?.presetId === preset.id ? presetStatus : null
        const isConnected = isConfigured && presetState.label === "Connected"
        const Icon = getPresetIcon(preset.id)
        return (
          <div
            key={preset.id}
            data-testid={`settings-preset-${preset.id}`}
            className="flex min-h-[60px] min-w-0 flex-col justify-center gap-0.5 rounded-lg py-2 pr-2 pl-3 shadow-[inset_0_0_0_1px_var(--line)] max-lg:justify-start"
          >
            <div className="flex h-7 items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-[var(--text-1)]">
                <Icon size={16} className="shrink-0 text-[var(--text-3)]" aria-hidden="true" />
                <span className="truncate">{preset.name}</span>
              </span>
              {isConfigured ? (
                <button
                  type="button"
                  onClick={() => scrollToConnectionRow(presetState.connection?.id)}
                  className="app-meta flex flex-none items-center gap-1.5 rounded-sm pr-1 hover:text-[var(--text-1)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
                >
                  <StatusIcon state={isConnected ? "done" : "warn"} className="size-3" />
                  <span className="max-lg:sr-only">{presetState.label}</span>
                </button>
              ) : !loading ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn("flex-none px-2", !isActive && "max-lg:w-7 max-lg:px-0")}
                  aria-label={isActive ? undefined : `Add ${preset.name}`}
                  onClick={() => { setActivePreset(isActive ? null : preset); setPresetCredentials({}); setPresetMcpUrl(""); setPresetStatus(null) }}
                >
                  {isActive ? "Cancel" : (
                    <>
                      <Plus aria-hidden="true" className="size-3.5" />
                      <span className="max-lg:hidden">Add</span>
                    </>
                  )}
                </Button>
              ) : null}
            </div>
            {/* A configured preset that still needs something says so in place of its description. */}
            <div className="truncate pr-1 text-xs text-[var(--text-3)] max-lg:line-clamp-2 max-lg:whitespace-normal">
              {isConfigured && presetState.detail ? presetState.detail : preset.description}
            </div>
            {status && !isActive && (
              <div className={cn("text-xs", status.type === "success" ? "text-[var(--ok)]" : status.type === "error" ? "text-[var(--bad)]" : "text-[var(--text-3)]")}>
                {status.message}
              </div>
            )}
            {isActive && (
              <div className="space-y-2 pt-2 pr-1">
                {preset.mcp_url_field && (
                  <>
                    <div className="text-xs leading-tight text-[var(--text-3)]">
                      Paste the full MCP server URL from Zapier&apos;s Connect tab. This URL is secret and can be rotated from Zapier later.
                    </div>
                    <PasswordInput
                      label={`${preset.name} ${preset.mcp_url_field.label}`}
                      type={preset.mcp_url_field.secret ? "password" : "text"}
                      value={presetMcpUrl}
                      onChange={e => setPresetMcpUrl(e.target.value)}
                      placeholder={preset.mcp_url_field.placeholder}
                      className={FIELD_CLASS}
                    />
                  </>
                )}
                {preset.auth_type === "oauth" ? (
                  <div className="text-xs leading-tight text-[var(--text-3)]">
                    {getConnectionPresetAuthorizationDescription()}
                  </div>
                ) : (
                  preset.auth_fields.map(field => (
                    <PasswordInput
                      key={field.key}
                      label={`${preset.name} ${field.label}`}
                      type={field.secret ? "password" : "text"}
                      value={presetCredentials[field.key] ?? ""}
                      onChange={e => {
                        const next = e.target.value
                        setPresetCredentials(prev => ({ ...prev, [field.key]: next }))
                      }}
                      placeholder={field.placeholder}
                      className={FIELD_CLASS}
                    />
                  ))
                )}
                {preset.mcp_transport === "stdio" ? (
                  <div className="text-xs leading-tight text-[var(--text-3)]">
                    {getStdioConnectionPresetDescription(preset)}
                  </div>
                ) : null}
                {status?.type === "error" && (
                  <div className="text-xs text-[var(--bad)]">{status.message}</div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs">
                    <a href={preset.docs_url} target="_blank" rel="noopener noreferrer" className="text-[var(--text-3)] hover:text-[var(--text-1)]">Docs</a>
                    {preset.credential_url ? (
                      <a href={preset.credential_url} target="_blank" rel="noopener noreferrer" className="text-[var(--text-1)] underline underline-offset-4">Get a token</a>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void addPresetConnection(preset)}
                    disabled={(!!preset.mcp_url_field && !presetMcpUrl.trim()) || (preset.auth_fields.some(f => !(presetCredentials[f.key] ?? "").trim())) || presetSaving}
                  >
                    {presetSaving ? "..." : preset.auth_type === "oauth" ? "Connect" : "Add"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
