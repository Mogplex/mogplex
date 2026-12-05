"use client"

import { useCallback, useState } from "react"
import { MoreHoriz } from "iconoir-react"
import {
  APPROVAL_ASK_BADGE,
  APPROVAL_ASK_HINT,
  asksBeforeRunning,
  getApprovalModeActionLabel,
  nextApprovalMode,
} from "@/lib/connections/approval"
import type { Connection } from "@/lib/types"
import {
  getConnectionPreset,
  needsNativeOAuthMigration,
} from "@/lib/connections/presets"
import { getConnectionDisplayState } from "@/lib/connections/presentation"
import {
  formatConnectionLastTested,
  getConnectionStatusDetail,
  getConnectionStatusLabel,
  type ConnectionHealthStatus,
} from "@/lib/connections/status"
import { Chip } from "@/components/kit/controls"
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table"
import { StatusDot, type StatusTone } from "@/components/kit/status-dot"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getPresetIcon } from "@/components/settings/preset-icons"
import { SkeletonList } from "@/components/skeleton-list"
import { cn } from "@/lib/utils"

/** dot, name, type, status, last tested, menu */
const COLUMNS = "8px minmax(0, 1.7fr) 88px minmax(0, 1fr) 128px 28px"

const HEALTH_TONE: Record<ConnectionHealthStatus, StatusTone> = {
  healthy: "ok",
  auth_failed: "warn",
  misconfigured: "warn",
  unreachable: "bad",
  error: "bad",
  testing: "info",
  unknown: "empty",
}

type ConnectionsTableProps = {
  connections: Connection[]
  loading: boolean
  mutateConnections: () => Promise<unknown>
  initiateOAuth: (connection: Pick<Connection, "id" | "source_preset">) => void
  setConnectionError: (error: string | null) => void
}

/**
 * Saved connections as 44px rows: health dot, name with its preset, disabled
 * and asks-first chips, type, the last test's detail, when it ran, and a
 * menu with OAuth, test, enable, approval and delete.
 */
export function ConnectionsTable({
  connections,
  loading,
  mutateConnections,
  initiateOAuth,
  setConnectionError,
}: ConnectionsTableProps) {
  const [testing, setTesting] = useState<string | null>(null)

  const updateConnectionSetting = useCallback(async (
    conn: Connection,
    patch: Pick<Connection, "is_enabled"> | Pick<Connection, "approval_mode">
  ) => {
    setConnectionError(null)
    try {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: conn.id, ...patch }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setConnectionError(data.error || "Failed to update connection")
        return
      }
      await mutateConnections()
    } catch {
      setConnectionError("Network error while updating connection")
    }
  }, [mutateConnections, setConnectionError])

  const removeConnection = useCallback(async (id: string) => {
    setConnectionError(null)
    try {
      const res = await fetch("/api/connections", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setConnectionError(data.error || "Failed to delete connection")
        return
      }
      await mutateConnections()
    } catch {
      setConnectionError("Network error while deleting connection")
    }
  }, [mutateConnections, setConnectionError])

  const testConnection = useCallback(async (id: string) => {
    setTesting(id)
    setConnectionError(null)
    try {
      const res = await fetch(`/api/connections/${id}/test`, { method: "POST" })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setConnectionError(data.error || "Failed to test connection")
      }
    } catch {
      setConnectionError("Network error while testing connection")
    }
    setTesting(null)
    await mutateConnections()
  }, [mutateConnections, setConnectionError])

  if (loading) {
    return <SkeletonList label="Loading connections" rows={2} className="py-1" rowClassName="h-11 rounded-lg" />
  }

  if (connections.length === 0) {
    return <p className="app-meta m-0 px-3 py-2">No connections yet. Add a service above or a custom connection below.</p>
  }

  return (
    <DataTable columns={COLUMNS}>
      <DataTableHead>
        <DataTableHeadCell />
        <DataTableHeadCell>Name</DataTableHeadCell>
        <DataTableHeadCell>Type</DataTableHeadCell>
        <DataTableHeadCell>Status</DataTableHeadCell>
        <DataTableHeadCell>Last tested</DataTableHeadCell>
        <DataTableHeadCell />
      </DataTableHead>
      {connections.map(c => {
        const preset = getConnectionPreset(c.source_preset)
        const displayState = getConnectionDisplayState({
          ...c,
          needsOAuthMigration: needsNativeOAuthMigration(c),
        })
        const RowIcon = getPresetIcon(c.source_preset)
        const statusLabel = getConnectionStatusLabel(c.health_status)
        return (
          <DataTableRow
            key={c.id}
            data-connection-id={c.id}
            className={cn(displayState.rowMuted && "opacity-60")}
          >
            <DataCell variant="lead">
              <StatusDot tone={HEALTH_TONE[c.health_status] ?? "empty"} label={statusLabel} pulse={c.health_status === "testing"} />
            </DataCell>
            <DataCell variant="main">
              <RowIcon size={16} className="shrink-0 text-[var(--text-3)]" aria-hidden="true" />
              <span className="shrink-0">{c.name}</span>
              {preset && <Chip className="min-w-0"><span className="truncate">preset · {preset.name}</span></Chip>}
              {!c.is_enabled && <Chip className="flex-none">disabled</Chip>}
              {asksBeforeRunning(c) && <Chip className="flex-none" title={APPROVAL_ASK_HINT}>{APPROVAL_ASK_BADGE}</Chip>}
            </DataCell>
            <DataCell>{c.type === "rest_api" ? "REST API" : "MCP Server"}</DataCell>
            <DataCell title={statusLabel}>{getConnectionStatusDetail(c)}</DataCell>
            <DataCell>{formatConnectionLastTested(c.last_tested_at)}</DataCell>
            <DataCell variant="end" className="overflow-visible">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Connection actions">
                    <MoreHoriz aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {displayState.oauthActionLabel && (
                    <>
                      <DropdownMenuItem onSelect={() => initiateOAuth(c)}>
                        {displayState.oauthActionLabel} OAuth
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onSelect={() => void testConnection(c.id)} disabled={testing === c.id}>
                    {testing === c.id ? "Testing..." : "Test Connection"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void updateConnectionSetting(c, { is_enabled: !c.is_enabled })}>
                    {c.is_enabled ? "Disable" : "Enable"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    title={APPROVAL_ASK_HINT}
                    onSelect={() => void updateConnectionSetting(c, { approval_mode: nextApprovalMode(c.approval_mode) })}
                  >
                    {getApprovalModeActionLabel(c.approval_mode)}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => void removeConnection(c.id)}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </DataCell>
          </DataTableRow>
        )
      })}
    </DataTable>
  )
}
