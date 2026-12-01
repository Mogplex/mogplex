/**
 * Compare-view data for one parallel group. Built from compact per-lane facts,
 * never from stored transcripts: the work-queue summary (status, pull request,
 * cost, branch) from session-queue-store, plus the lane's journaled file edits
 * and its latest run_checks result from control_tool_executions.
 */

import type { UIMessage } from "ai";
import { z } from "zod";
import { repositoryCheckResultSchema } from "@/lib/agents/orchestrator/checks/receipt";
import { collectChangedFiles } from "./changed-files";
import type { ControlSessionQueue } from "./session-types";

export type ParallelLaneCheck = {
  kind: z.infer<typeof repositoryCheckResultSchema>["kind"];
  status: z.infer<typeof repositoryCheckResultSchema>["status"];
};

export type ParallelLaneChecks = {
  headline: string;
  verified: boolean;
  rows: ParallelLaneCheck[];
};

export type ParallelLaneSummary = {
  sessionId: string;
  lane: number;
  title: string;
  modelId: string | null;
  archived: boolean;
  /** Work-queue state shared with the session list; absent when unreadable. */
  queue?: ControlSessionQueue;
  files: Array<{ path: string; additions: number; deletions: number }>;
  additions: number;
  deletions: number;
  checks: ParallelLaneChecks | null;
};

export type ParallelGroupSummary = {
  groupId: string;
  lanes: ParallelLaneSummary[];
};

export type ParallelLaneSessionRow = {
  id: string;
  title: string;
  model_id: string | null;
  archived: boolean;
};

/** One completed, journaled tool call: a file edit or a run_checks result. */
export type ParallelLaneExecutionRow = {
  conversation_id: string;
  tool_call_id: string;
  tool_name: string;
  input: unknown;
  output: unknown;
};

export const RUN_CHECKS_TOOL = "run_checks";

const receiptSchema = z.object({
  verified: z.boolean(),
  error: z.string().nullish(),
  checks: z.array(
    repositoryCheckResultSchema.pick({
      kind: true,
      status: true,
      exitCode: true,
    })
  ),
});

/** Same precedence as the timeline's verification card. */
function checksHeadline(
  verified: boolean,
  rows: ParallelLaneCheck[],
  error: string | null | undefined
): string {
  if (verified) return "All checks passed";
  const failed = rows.filter((row) => row.status === "failed").length;
  if (failed > 0)
    return `${failed} ${failed === 1 ? "check" : "checks"} failed`;
  if (error) return "Checks unconfirmed";
  if (rows.some((row) => row.status === "skipped"))
    return "Checks limited by request";
  return "Checks unavailable";
}

function laneChecks(output: unknown): ParallelLaneChecks | null {
  const parsed = receiptSchema.safeParse(output);
  if (!parsed.success) return null;
  const receipt = parsed.data;
  const rows = receipt.checks.map(({ kind, status }) => ({ kind, status }));
  const verified =
    receipt.verified &&
    !receipt.error &&
    receipt.checks.length > 0 &&
    receipt.checks.every(
      (check) => check.status === "passed" && check.exitCode === 0
    );
  return {
    headline: checksHeadline(verified, rows, receipt.error),
    verified,
    rows,
  };
}

/** Journaled edits as tool parts, so the Changes pane's parser applies. */
function laneFiles(edits: ParallelLaneExecutionRow[]) {
  if (edits.length === 0) return [];
  const message = {
    id: "lane-edits",
    role: "assistant",
    parts: edits.map((edit) => ({
      type: `tool-${edit.tool_name}`,
      toolCallId: edit.tool_call_id,
      state: "output-available",
      input: edit.input,
      output: edit.output,
    })),
  } as UIMessage;
  return collectChangedFiles([message]).map(
    ({ path, additions, deletions }) => ({ path, additions, deletions })
  );
}

/**
 * Per-lane compare data. `sessions` must be in lane order and every row must
 * already be scoped to one owner and group; `executions` in completion order.
 */
export function summarizeParallelGroup(input: {
  groupId: string;
  sessions: ParallelLaneSessionRow[];
  queues: ReadonlyMap<string, ControlSessionQueue>;
  executions: ParallelLaneExecutionRow[];
}): ParallelGroupSummary {
  const edits = new Map<string, ParallelLaneExecutionRow[]>();
  const checks = new Map<string, unknown>();
  for (const row of input.executions) {
    if (row.tool_name === RUN_CHECKS_TOOL) {
      checks.set(row.conversation_id, row.output);
      continue;
    }
    const list = edits.get(row.conversation_id) ?? [];
    list.push(row);
    edits.set(row.conversation_id, list);
  }
  const lanes = input.sessions.map((session, index) => {
    const files = laneFiles(edits.get(session.id) ?? []);
    return {
      sessionId: session.id,
      lane: index + 1,
      title: session.title,
      modelId: session.model_id,
      archived: session.archived,
      queue: input.queues.get(session.id),
      files,
      additions: files.reduce((sum, file) => sum + file.additions, 0),
      deletions: files.reduce((sum, file) => sum + file.deletions, 0),
      checks: checks.has(session.id)
        ? laneChecks(checks.get(session.id))
        : null,
    };
  });
  return { groupId: input.groupId, lanes };
}
