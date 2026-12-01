import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  lanePosition,
  type ParallelLaneCallRow,
  type ParallelLanePosition,
  type ParallelLaneSessionRow,
  type ParallelLaneWorktreeRow,
} from "./parallel-runs";

type Client = Pick<SupabaseClient, "from">;

/**
 * Every row the compare view needs for one owner's group, in three queries
 * regardless of lane count. Archived lanes stay in the group so lane numbers
 * never shift after the operator keeps one.
 */
export async function loadParallelGroupRows(input: {
  userId: string;
  groupId: string;
  client?: Client;
}): Promise<{
  sessions: ParallelLaneSessionRow[];
  calls: ParallelLaneCallRow[];
  worktrees: ParallelLaneWorktreeRow[];
}> {
  const client = input.client ?? supabaseAdmin;
  const { data: sessions, error } = await client
    .from("control_sessions")
    .select("id, title, model_id, archived, orchestration_run_id, messages")
    .eq("user_id", input.userId)
    .eq("parallel_group_id", input.groupId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (sessions ?? []) as ParallelLaneSessionRow[];
  if (rows.length === 0) return { sessions: [], calls: [], worktrees: [] };
  const runIds = rows.flatMap((row) =>
    row.orchestration_run_id ? [row.orchestration_run_id] : []
  );
  const [calls, worktrees] = await Promise.all([
    client
      .from("ai_calls")
      .select(
        "conversation_id, status, input_tokens, output_tokens, cost_usd, started_at"
      )
      .eq("user_id", input.userId)
      .in(
        "conversation_id",
        rows.map((row) => row.id)
      ),
    runIds.length > 0
      ? client
          .from("orchestration_worktrees")
          .select("run_id, branch_name, status")
          .eq("user_id", input.userId)
          .in("run_id", runIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (calls.error) throw new Error(calls.error.message);
  if (worktrees.error) throw new Error(worktrees.error.message);
  return {
    sessions: rows,
    calls: (calls.data ?? []) as ParallelLaneCallRow[],
    worktrees: (worktrees.data ?? []) as ParallelLaneWorktreeRow[],
  };
}

/** Where an owned session sits in its group, for the coordinator prompt. */
export async function loadParallelLanePosition(input: {
  userId: string;
  sessionId: string;
  groupId: string;
  client?: Client;
}): Promise<ParallelLanePosition | null> {
  const client = input.client ?? supabaseAdmin;
  const { data, error } = await client
    .from("control_sessions")
    .select("id")
    .eq("user_id", input.userId)
    .eq("parallel_group_id", input.groupId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return lanePosition(
    (data ?? []).map((row: { id: string }) => row.id),
    input.sessionId
  );
}
