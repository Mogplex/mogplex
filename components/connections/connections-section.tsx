"use client"

import { useState, useMemo, useCallback, useEffect } from "react"
import useSWR from "swr"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import type { Connection } from "@/lib/types"
import { fetchJsonObject } from "@/lib/client-fetch"
import {
  CONNECTION_PRESETS,
  CONNECTION_PRESET_MANUAL_HINT,
  getConnectionAuthorizationPath,
} from "@/lib/connections/presets"
import { getPresetConnectionState } from "@/lib/connections/presentation"
import { Banner } from "@/components/kit/banner"
import { SectionLabel } from "@/components/kit/controls"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { PresetGrid } from "./preset-grid"
import { ConnectionsTable } from "./connections-table"
import { AddConnectionForm } from "./add-connection-form"
import { SlackPanel } from "./slack-panel"

const EMPTY_CONNECTIONS: Connection[] = []

/**
 * Integrations tab: quick-add preset cards, the connections table and the
 * add form in the main column, the Slack panel in a 360px side column from
 * 1280 (stacked below that).
 */
export function ConnectionsSection() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [oauthStatus] = useState<string | null>(() => searchParams?.get("oauth") ?? null)

  const { data: connectionsData, error: connSWRError, mutate: mutateConnections } = useSWR<{ connections: Connection[] }>(
    "/api/connections",
    (url: string) => fetchJsonObject<{ connections: Connection[] }>(url, "Failed to load connections"),
  )
  const connections = connectionsData?.connections ?? EMPTY_CONNECTIONS
  const connError = connSWRError ? "Unable to load connections" : null
  // Preset status and the table stay neutral until the first load resolves.
  const connectionsLoading = !connectionsData && !connSWRError
  const [connectionError, setConnectionError] = useState<string | null>(null)

  const oauthNotice = useMemo(() => {
    switch (oauthStatus) {
      case "success":
        return { tone: "text-[var(--ok)]", message: "OAuth connection established. Run a test to verify tools." }
      case "invalid_state":
        return { tone: "text-[var(--bad)]", message: "OAuth sign-in could not be verified. Try connecting again." }
      case "not_found":
        return { tone: "text-[var(--bad)]", message: "The connection could not be found for OAuth completion." }
      case "token_error":
        return { tone: "text-[var(--bad)]", message: "OAuth token exchange failed. Try reconnecting the connection." }
      case "setup_error":
        return { tone: "text-[var(--bad)]", message: "OAuth setup failed before redirect. Check the preset configuration and try again." }
      default:
        return null
    }
  }, [oauthStatus])

  useEffect(() => {
    if (oauthStatus === "success") {
      void mutateConnections()
    }
  }, [mutateConnections, oauthStatus])

  useEffect(() => {
    if (!oauthStatus) return
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    params.delete("oauth")
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [oauthStatus, pathname, router])

  const initiateOAuth = useCallback((connection: Pick<Connection, "id">) => {
    window.location.href = getConnectionAuthorizationPath({
      connectionId: connection.id,
    })
  }, [])

  const presetStates = useMemo(
    () =>
      Object.fromEntries(
        CONNECTION_PRESETS.map((preset) => [
          preset.id,
          getPresetConnectionState(
            {
              presetId: preset.id,
              requiresOAuth: preset.auth_type === "oauth",
            },
            connections
          ),
        ])
      ) as Record<string, ReturnType<typeof getPresetConnectionState>>,
    [connections]
  )

  const configuredPresetIds = useMemo(() => new Set(
    Object.entries(presetStates)
      .filter(([, state]) => !state.isAddable)
      .map(([presetId]) => presetId)
  ), [presetStates])

  const count = connections.length
  return (
    <div data-testid="connections-integrations" className="mt-2 grid items-start gap-4 xl:mt-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <SectionLabel
          meta={
            <span data-testid="settings-preset-manual-hint" className="text-[var(--text-4)] max-lg:hidden">
              {CONNECTION_PRESET_MANUAL_HINT}
            </span>
          }
        >
          Quick add
        </SectionLabel>
        {oauthNotice && (
          <p className={cn("app-meta mb-2", oauthNotice.tone)}>{oauthNotice.message}</p>
        )}
        {connError && (
          <Banner
            className="mb-2"
            lead={`${connError}.`}
            action={<Button type="button" variant="secondary" size="sm" onClick={() => void mutateConnections()}>Retry</Button>}
          />
        )}
        <PresetGrid
          presetStates={presetStates}
          configuredPresetIds={configuredPresetIds}
          loading={connectionsLoading}
          mutateConnections={mutateConnections}
          initiateOAuth={initiateOAuth}
        />

        <SectionLabel className="mt-4" meta={connectionsLoading ? undefined : <span className="max-lg:hidden">{`${count} ${count === 1 ? "connection" : "connections"}`}</span>}>
          Connections
        </SectionLabel>
        <ConnectionsTable
          connections={connections}
          loading={connectionsLoading}
          mutateConnections={mutateConnections}
          initiateOAuth={initiateOAuth}
          setConnectionError={setConnectionError}
        />

        <SectionLabel className="mt-4">Add connection</SectionLabel>
        <AddConnectionForm
          mutateConnections={mutateConnections}
          connectionError={connectionError}
          setConnectionError={setConnectionError}
        />
      </div>

      <SlackPanel />
    </div>
  )
}
