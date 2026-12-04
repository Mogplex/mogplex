import { tool } from "ai";
import { z } from "zod";
import { redactSecretsInText } from "@/lib/ai-telemetry";
import {
  buildObservabilityIncidentId,
  presentObservabilityFailure,
} from "@/lib/observability/user-facing-errors";
import type { FlowRunRecord } from "@/lib/types";
import { listOwnedFlowRuns } from "./api-run-queries";
import { getRunLatestReason } from "./run-presentation";

function summarizeAssistantRun(run: FlowRunRecord) {
  const incident = buildObservabilityIncidentId("run", run.id);
  const timeoutMs =
    run.latest_dispatch_event?.metadata?.model_effective_timeout_ms;
  const reason = getRunLatestReason(run);
  return {
    id: run.id,
    startedAt: run.started_at ?? run.created_at,
    trigger: run.source_type,
    status: run.status,
    durationMs: run.duration_ms,
    failure:
      run.status === "failed" && reason
        ? presentObservabilityFailure(reason, incident)
        : null,
    modelTimeoutMs: typeof timeoutMs === "number" ? timeoutMs : null,
    steps: run.node_runs.map((node) => ({
      label: redactSecretsInText(node.node_label || node.node_id),
      status: node.status,
      durationMs: node.duration_ms,
      failure: node.error
        ? presentObservabilityFailure(node.error, incident)
        : null,
    })),
  };
}

export function createRecentRunsTool(userId: string, flowId: string) {
  return tool({
    description:
      "Read the most recent executions of this automation, newest first, with recorded step outcomes and failure reasons.",
    inputSchema: z.object({}),
    execute: async () => {
      try {
        const runs = await listOwnedFlowRuns(userId, flowId);
        return { runs: runs.map(summarizeAssistantRun) };
      } catch (error) {
        console.error("[flow-assistant] could not read recent runs", error);
        return { error: "Run history could not be loaded." };
      }
    },
  });
}
