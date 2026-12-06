"use client"

import { useState, useCallback } from "react"
import { Segmented, SelectField } from "@/components/kit/controls"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/ui/password-input"
import { getConnectionAuthorizationPath } from "@/lib/connections/presets"
import {
  CONNECTION_AUTH_OPTIONS,
  MCP_CONNECTION_AUTH_OPTIONS,
  INITIAL_CONNECTION_FORM,
  getDefaultAuthHeader,
  type ConnectionForm,
} from "./connection-form"

/** 28px field in the inline form, matching the kit select beside it. */
const SECRET_CLASS = "h-10 rounded-lg bg-[var(--wash)] shadow-none focus-visible:shadow-[inset_0_0_0_1px_var(--text-4)] lg:h-7"

type AddConnectionFormProps = {
  mutateConnections: () => Promise<unknown>
  connectionError: string | null
  setConnectionError: (error: string | null) => void
}

/**
 * Inline add form: the REST API / MCP Server segmented control, name and
 * description on the first row, the URL, transport and auth fields on the
 * second, the submit at the end. Fields are 28px kit inputs; on phones they
 * stack at 40px with the selects sharing a row.
 */
export function AddConnectionForm({
  mutateConnections,
  connectionError,
  setConnectionError,
}: AddConnectionFormProps) {
  const [newConn, setNewConn] = useState<ConnectionForm>(INITIAL_CONNECTION_FORM)
  const [connectionSaving, setConnectionSaving] = useState(false)

  const addConnection = useCallback(async () => {
    if (!newConn.name.trim()) return
    if (newConn.type === "rest_api" && !newConn.base_url.trim()) return
    if (newConn.type === "mcp_server" && !newConn.mcp_url.trim()) return
    setConnectionSaving(true)
    setConnectionError(null)
    try {
      // A credential typed under another auth type stays in form state; OAuth
      // sign-in must never send it on as a client secret.
      const { credentials: _credentials, ...withoutCredentials } = newConn
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          newConn.auth_type === "oauth" ? withoutCredentials : newConn
        ),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setConnectionError(data.error || "Failed to add connection")
        return
      }

      const { connection } = await res.json().catch(() => ({})) as {
        connection?: { id?: string }
      }
      if (newConn.auth_type === "oauth" && connection?.id) {
        window.location.href = getConnectionAuthorizationPath({
          connectionId: connection.id,
        })
        return
      }

      setNewConn(INITIAL_CONNECTION_FORM)
      await mutateConnections()
    } catch {
      setConnectionError("Network error while adding connection")
    } finally {
      setConnectionSaving(false)
    }
  }, [newConn, mutateConnections, setConnectionError])

  const setAuthType = (authType: string) =>
    setNewConn(p => ({ ...p, auth_type: authType, auth_header: getDefaultAuthHeader(authType) }))
  const credentialLabel = `${newConn.name.trim() || "Connection"} credential`
  const isMcp = newConn.type === "mcp_server"
  const needsHeader = newConn.auth_type === "bearer" || newConn.auth_type === "api_key"
  const needsCredential = newConn.auth_type !== "none" && newConn.auth_type !== "oauth"

  return (
    <div className="space-y-2">
      {connectionError && (
        <p role="alert" className="app-meta m-0 text-[var(--bad)]">{connectionError}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Connection type"
          className="max-lg:w-full max-lg:[&>button]:flex-1 max-lg:[&>button]:justify-center"
          value={newConn.type}
          onChange={nextType => setNewConn((p) => {
            // Back on MCP Server, a form left without auth returns to the
            // OAuth default rather than a token field.
            const nextAuthType = nextType === "mcp_server" && p.auth_type === "none"
              ? "oauth"
              : nextType === "rest_api" && p.auth_type === "oauth"
                ? "none"
                : p.auth_type

            return {
              ...p,
              type: nextType,
              auth_type: nextAuthType,
              auth_header: getDefaultAuthHeader(nextAuthType),
            }
          })}
          options={[
            { value: "rest_api", label: "REST API" },
            { value: "mcp_server", label: "MCP Server" },
          ]}
        />
        <input aria-label="Connection name" value={newConn.name} onChange={e => setNewConn(p => ({ ...p, name: e.target.value }))} placeholder="name" className="app-input w-full max-lg:h-10 lg:w-[180px]" />
        <input aria-label="Connection description" value={newConn.description} onChange={e => setNewConn(p => ({ ...p, description: e.target.value }))} placeholder="description (optional)" className="app-input w-full max-lg:h-10 lg:min-w-[200px] lg:flex-1" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isMcp ? (
          <input aria-label="MCP server URL" value={newConn.mcp_url} onChange={e => setNewConn(p => ({ ...p, mcp_url: e.target.value }))} placeholder="https://mcp.example.com" className="app-input w-full font-mono max-lg:h-10 lg:min-w-[240px] lg:flex-1" />
        ) : (
          <input aria-label="Base URL" value={newConn.base_url} onChange={e => setNewConn(p => ({ ...p, base_url: e.target.value }))} placeholder="https://api.example.com" className="app-input w-full font-mono max-lg:h-10 lg:min-w-[240px] lg:flex-1" />
        )}
        {isMcp && (
          <SelectField label="Transport" className="max-lg:flex-1 max-lg:[&>select]:h-10 max-lg:[&>select]:w-full" value={newConn.mcp_transport} onChange={e => setNewConn(p => ({ ...p, mcp_transport: e.target.value as "sse" | "http" }))}>
            <option value="http">HTTP</option>
            <option value="sse">SSE</option>
          </SelectField>
        )}
        <SelectField label="Authentication" className="max-lg:flex-1 max-lg:[&>select]:h-10 max-lg:[&>select]:w-full" value={newConn.auth_type} onChange={e => setAuthType(e.target.value)}>
          {(isMcp ? MCP_CONNECTION_AUTH_OPTIONS : CONNECTION_AUTH_OPTIONS).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </SelectField>
        {needsCredential && (
          <PasswordInput
            label={credentialLabel}
            containerClassName="w-full lg:w-[200px]"
            value={newConn.credentials}
            onChange={e => setNewConn(p => ({ ...p, credentials: e.target.value }))}
            placeholder={isMcp ? (newConn.auth_type === "api_key" ? "API key" : newConn.auth_type === "basic" ? "base64 user:pass" : "token") : "credential"}
            type="password"
            className={SECRET_CLASS}
          />
        )}
        {needsHeader && (
          <input
            aria-label="Auth header name"
            value={newConn.auth_header}
            onChange={e => setNewConn(p => ({ ...p, auth_header: e.target.value }))}
            placeholder={newConn.auth_type === "api_key" ? "X-API-Key" : "Authorization"}
            className="app-input w-full font-mono max-lg:h-10 lg:w-[160px]"
          />
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="max-lg:h-10 max-lg:w-full"
          onClick={() => void addConnection()}
          disabled={connectionSaving}
        >
          {connectionSaving
            ? "Adding..."
            : isMcp && newConn.auth_type === "oauth"
              ? "Add and sign in"
              : "Add Connection"}
        </Button>
      </div>
    </div>
  )
}
