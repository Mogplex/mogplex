import { describe, expect, it } from "vitest";
import type { PendingApproval } from "@/lib/flows/approvals-client";
import {
  approvalExpiry,
  attentionOpenCount,
  formatQueueCount,
  queueCount,
  presentApproval,
} from "./attention";

const now = Date.parse("2026-12-05T12:00:00Z");

const toolApproval = {
  id: "approval-1",
  job_run_id: "run-1",
  flow_id: "flow-1",
  node_id: "node-1",
  created_at: "2026-12-05T11:48:00Z",
  expires_at: "2026-12-05T12:48:00Z",
  wait_config: {
    kind: "tool_approval",
    toolName: "github_merge_pull_request",
    toolCallId: "call-1",
    toolInput: "{}",
    nodeId: "node-1",
    nodeLabel: "Merge PR",
    agentName: "Release train",
    repoFullName: "Mogplex/mogplex",
  },
} as unknown as PendingApproval;

describe("approvalExpiry", () => {
  it("should print minutes, seconds, hours or expiring", () => {
    expect(approvalExpiry("2026-12-05T12:48:00Z", now)).toBe("expires in 48m");
    expect(approvalExpiry("2026-12-05T12:00:30Z", now)).toBe("expires in 30s");
    expect(approvalExpiry("2026-12-05T14:05:00Z", now)).toBe(
      "expires in 2h 5m"
    );
    expect(approvalExpiry("2026-12-05T11:00:00Z", now)).toBe("expiring");
    expect(approvalExpiry(null, now)).toBeNull();
  });
});

describe("presentApproval", () => {
  it("should give a tool approval its tool chip, node and agent title, and repo meta", () => {
    const card = presentApproval(toolApproval, now);
    expect(card.chip).toBe("github_merge_pull_request");
    expect(card.title).toBe("Merge PR · Release train");
    expect(card.meta).toMatch(
      /^Mogplex\/mogplex · requested \d+m ago · expires in 48m$/
    );
  });

  it("should give a manual gate its prompt as the title", () => {
    const manual = {
      ...toolApproval,
      expires_at: null,
      wait_config: { kind: "manual_approval", prompt: "Ship the release?" },
    } as unknown as PendingApproval;
    const card = presentApproval(manual, now);
    expect(card.chip).toBe("Manual approval");
    expect(card.title).toBe("Ship the release?");
    expect(card.meta).toBe("requested 12m ago");
    expect(card.toolInput).toBeNull();
  });
});

describe("attentionOpenCount", () => {
  const settled = (total: number, more = false) => ({
    settled: true,
    failed: false,
    total,
    more,
  });

  it("should add the three queues once all have settled", () => {
    expect(attentionOpenCount([settled(1), settled(2), settled(0)])).toEqual({
      total: 3,
      more: false,
    });
  });

  it("should stay unknown while a queue loads or after one fails", () => {
    expect(
      attentionOpenCount([
        settled(1),
        { settled: false, failed: false, total: 0 },
        settled(0),
      ])
    ).toBeUndefined();
    expect(
      attentionOpenCount([
        { settled: true, failed: true, total: 0 },
        settled(2),
        settled(0),
      ])
    ).toBeUndefined();
  });

  it("should carry a capped approvals page through as more", () => {
    const open = attentionOpenCount([
      settled(50, true),
      settled(2),
      settled(0),
    ]);
    expect(open).toEqual({ total: 52, more: true });
    expect(formatQueueCount(open ?? { total: 0, more: false })).toBe("52+");
    expect(formatQueueCount({ total: 1200, more: false })).toBe("1,200");
  });
});

describe("queueCount", () => {
  const read = (data: { n: number }) => ({ total: data.n, more: false });

  it("should count a queue that loaded cleanly", () => {
    expect(queueCount({ data: { n: 3 } }, read)).toEqual({
      total: 3,
      more: false,
    });
  });

  it("should drop a stale count when a refetch failed", () => {
    expect(
      queueCount({ data: { n: 3 }, error: new Error("500") }, read)
    ).toBeUndefined();
    expect(queueCount({}, read)).toBeUndefined();
  });
});
