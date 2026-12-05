"use client";

import { useCallback, useMemo, useState } from "react";
import useSWR from "swr";
import { useRepos } from "@/hooks/use-repos";
import { toast } from "@/hooks/use-toast";
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh";
import { mutateJson } from "@/lib/client-fetch";
import type {
  AuthUserResponse,
  Installation,
  TriggerWithAgent,
} from "./triggers-pane-types";
import {
  fetcher,
  getInstallationAccountScope,
  getInstallationLabel,
  getInstallationRepoSummary,
} from "./triggers-pane-types";
import { InlineTriggerForm } from "./inline-trigger-form";
import { TriggersEmptyState } from "./triggers-empty-state";
import { TriggerRow } from "./trigger-row";
import { SkeletonList } from "@/components/skeleton-list";
import { SectionLabel, Toolbar } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";

export function TriggersPane() {
  // Installation triggers belong to the user, independently of project scope.
  const {
    data: triggers,
    mutate: mutateTriggers,
    isLoading,
  } = useSWR<TriggerWithAgent[]>("/api/triggers", fetcher);
  const { data: installations, mutate: mutateInstallations } = useSWR<
    Installation[]
  >("/api/github/installations", fetcher);
  const { data: authData } = useSWR<AuthUserResponse>("/api/auth/user", fetcher);
  const { repos, mutate: mutateRepos } = useRepos();
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const realtimeSpecs = useMemo(
    () => [
      { table: "triggers", filter: "user_id=eq.$USER_ID" },
      { table: "github_installations", filter: "user_id=eq.$USER_ID" },
      { table: "repos", filter: "user_id=eq.$USER_ID" },
      { table: "job_runs" },
      { table: "automation_dispatch_events", filter: "user_id=eq.$USER_ID" },
    ],
    []
  );
  const refreshAll = useCallback(
    () => Promise.all([mutateTriggers(), mutateInstallations(), mutateRepos()]),
    [mutateInstallations, mutateRepos, mutateTriggers]
  );

  useRealtimeRouteRefresh({
    channelName: "triggers-pane",
    specs: realtimeSpecs,
    onInvalidate: refreshAll,
  });

  const installationMap = new Map(
    (installations || []).map((i) => [i.installation_id, i])
  );

  const toggleEnabled = async (trigger: TriggerWithAgent) => {
    setTogglingId(trigger.id);
    try {
      await mutateJson("/api/triggers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: trigger.id, enabled: !trigger.enabled }),
      });
      await mutateTriggers();
    } catch (error) {
      toast({ title: "Cannot change trigger", description: error instanceof Error ? error.message : "Action failed", variant: "destructive" });
    } finally {
      setTogglingId(null);
    }
  };

  const deleteTrigger = async (id: string) => {
    setDeletingId(id);
    try {
      await mutateJson(`/api/triggers?id=${id}`, { method: "DELETE" });
      await mutateTriggers();
      toast({ variant: "info", title: "Trigger deleted" });
    } catch (error) {
      toast({
        title: "Cannot delete trigger",
        description: error instanceof Error ? error.message : "Action failed",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="pt-4">
        <SkeletonList label="Loading triggers" rowClassName="h-11 rounded-lg" />
      </div>
    );
  }

  const triggerList = triggers || [];
  const installationCount = installations?.length ?? 0;
  const syncedRepoCount = repos?.length ?? 0;
  const user = authData?.user ?? null;

  // Group by installation
  const grouped = new Map<number, TriggerWithAgent[]>();
  for (const t of triggerList) {
    const existing = grouped.get(t.installation_id) || [];
    existing.push(t);
    grouped.set(t.installation_id, existing);
  }

  return (
    <div className="flex flex-col">
      <Toolbar>
        <span className="app-meta">
          {triggerList.length} trigger{triggerList.length !== 1 ? "s" : ""}
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="ml-auto"
          onClick={() => setShowForm((f) => !f)}
        >
          {showForm ? "Close form" : "New trigger"}
        </Button>
      </Toolbar>

      {showForm && (
        <div className="app-panel app-panel--flush mb-3 overflow-hidden">
          <InlineTriggerForm
            onCreated={() => {
              setShowForm(false);
              void refreshAll();
            }}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}

      {triggerList.length === 0 && !showForm && (
        <TriggersEmptyState
          installationCount={installationCount}
          syncedRepoCount={syncedRepoCount}
          user={user}
          onCreateClick={() => setShowForm(true)}
        />
      )}
      {Array.from(grouped.entries()).map(([installId, items]) => {
        const inst = installationMap.get(installId);
        return (
          <div key={installId}>
            {grouped.size > 1 && (
              <SectionLabel className="px-3">
                {inst
                  ? `${getInstallationLabel(inst)} · ${getInstallationAccountScope(inst)} · ${getInstallationRepoSummary(inst)}`
                  : `Installation ${installId}`}
              </SectionLabel>
            )}
            {items.map((trigger) => (
              <TriggerRow
                key={trigger.id}
                trigger={trigger}
                onToggle={() => void toggleEnabled(trigger)}
                onDelete={() => void deleteTrigger(trigger.id)}
                isToggling={togglingId === trigger.id}
                isDeleting={deletingId === trigger.id}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
