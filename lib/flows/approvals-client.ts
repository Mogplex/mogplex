import type {
  FlowAwaitEventConfig,
  FlowToolApprovalWaitConfig,
} from "@/lib/types";

/**
 * SWR key for pending workflow approvals. The status bar's attention count and
 * Observability's approval list share this key, so resolving an approval in one
 * updates the other from the same cache entry.
 */
export const PENDING_APPROVALS_KEY = "/api/flows/approvals";

export type PendingApproval = {
  id: string;
  job_run_id: string;
  flow_id: string;
  node_id: string;
  wait_config:
    | FlowToolApprovalWaitConfig
    | Extract<FlowAwaitEventConfig, { kind: "manual_approval" }>;
  created_at: string;
  expires_at: string | null;
};

export type PendingApprovalsResponse = {
  approvals: PendingApproval[];
  hasMore?: boolean;
};

/** Fetches pending approvals; a non-2xx response throws so SWR reports an error. */
export async function fetchPendingApprovals(
  url: string = PENDING_APPROVALS_KEY
): Promise<PendingApprovalsResponse> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}`);
  const body = (await res.json()) as Partial<PendingApprovalsResponse>;
  return {
    approvals: Array.isArray(body.approvals) ? body.approvals : [],
    hasMore: body.hasMore === true,
  };
}
