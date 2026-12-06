import { describe, expect, it } from "vitest";
import type { Flow, FlowGraph } from "@/lib/types";
import {
  automationLifecycle,
  automationListCounts,
  automationNeedsAttention,
  automationRowIcon,
  automationSummaryLine,
  runOutcomeIcon,
  automationTriggerLabel,
  filterAutomations,
  formatRunCostUsd,
  splitAutomationName,
} from "./automation-list";

const PR_OPENED = { event: "pr_opened" };
const DAY_MS = 24 * 60 * 60 * 1000;

function graph(
  data: Record<string, unknown> = PR_OPENED,
  extraNodes = 2
): FlowGraph {
  return {
    nodes: [
      {
        id: "start",
        type: "start",
        position: { x: 0, y: 0 },
        data: { label: "Start", ...data },
      },
      ...Array.from({ length: extraNodes }, (_, index) => ({
        id: `end-${index}`,
        type: "end" as const,
        position: { x: 0, y: 0 },
        data: { label: "Done" },
      })),
    ],
    edges: [],
  } as FlowGraph;
}

type ListFlow = Parameters<typeof automationLifecycle>[0];

function flow(overrides: Partial<Flow> = {}): ListFlow {
  return {
    id: "flow-1",
    name: "PR review",
    status: "inactive",
    published_version_id: null,
    draft_graph: graph(),
    source_kind: "github",
    ...overrides,
  } as ListFlow;
}

const live = flow({
  id: "live",
  name: "Live one",
  status: "active",
  published_version_id: "v1",
});
const paused = flow({
  id: "paused",
  name: "Paused one",
  published_version_id: "v1",
});
const draft = flow({ id: "draft", name: "Draft one" });
const failing = flow({
  id: "failing",
  name: "Failing one",
  status: "active",
  published_version_id: "v1",
  last_run_status: "failed",
  last_run_started_at: new Date().toISOString(),
});

describe("automationLifecycle", () => {
  it("should read live, paused, and draft from status and publication", () => {
    expect(automationLifecycle(live)).toBe("live");
    expect(automationLifecycle(paused)).toBe("paused");
    expect(automationLifecycle(draft)).toBe("draft");
  });
});

describe("automationNeedsAttention", () => {
  it("should flag a published automation whose latest run failed", () => {
    expect(automationNeedsAttention(failing)).toBe(true);
  });

  it("should flag recent failures, start failures, and stuck runs", () => {
    expect(automationNeedsAttention({ ...paused, failed_24h: 1 })).toBe(true);
    expect(automationNeedsAttention({ ...live, start_failed_24h: 2 })).toBe(
      true
    );
    expect(
      automationNeedsAttention({ ...live, last_run_repairable: true })
    ).toBe(true);
  });

  it("should stop flagging a failed latest run once it is older than a week", () => {
    const now = Date.parse("2026-12-01T12:00:00.000Z");
    const failedDaysAgo = (days: number) => ({
      ...failing,
      last_run_started_at: new Date(now - days * DAY_MS).toISOString(),
    });
    expect(automationNeedsAttention(failedDaysAgo(6), now)).toBe(true);
    expect(automationNeedsAttention(failedDaysAgo(8), now)).toBe(false);
    expect(
      automationNeedsAttention({ ...failing, last_run_started_at: null }, now)
    ).toBe(false);
  });

  it("should not flag healthy automations or drafts with failed test runs", () => {
    expect(
      automationNeedsAttention({ ...live, last_run_status: "success" })
    ).toBe(false);
    expect(
      automationNeedsAttention({ ...draft, last_run_status: "failed" })
    ).toBe(false);
  });
});

describe("automationListCounts", () => {
  it("should count each lifecycle, attention across them, and the week's spend", () => {
    const { counts, costLast7dUsd } = automationListCounts([
      { ...live, cost_7d_usd: 1.25 },
      paused,
      draft,
      { ...failing, cost_7d_usd: 0.5 },
    ]);
    expect(counts).toEqual({
      all: 4,
      live: 2,
      draft: 1,
      paused: 1,
      attention: 1,
    });
    expect(costLast7dUsd).toBeCloseTo(1.75);
  });
});

describe("filterAutomations", () => {
  const flows = [live, paused, draft, failing];

  it("should keep only the selected lifecycle, with attention cutting across it", () => {
    expect(filterAutomations(flows, "live", "").map((f) => f.id)).toEqual([
      "live",
      "failing",
    ]);
    expect(filterAutomations(flows, "draft", "").map((f) => f.id)).toEqual([
      "draft",
    ]);
    expect(filterAutomations(flows, "attention", "").map((f) => f.id)).toEqual([
      "failing",
    ]);
    expect(filterAutomations(flows, "all", "")).toHaveLength(4);
  });

  it("should match the search against trigger and scoped repositories", () => {
    const scoped = flow({
      id: "scoped",
      draft_graph: graph({
        event: "schedule",
        filter: { scope: "all", repos: ["acme/web"] },
      }),
      source_kind: "schedule",
    });
    expect(
      filterAutomations([live, scoped], "all", "ACME/").map((f) => f.id)
    ).toEqual(["scoped"]);
    expect(
      filterAutomations([live, scoped], "all", "schedule").map((f) => f.id)
    ).toEqual(["scoped"]);
  });

  it("should match repositories scoped in the draft or the published version", () => {
    const published = graph({
      event: "pr_opened",
      filter: { scope: "all", repos: ["acme/api"] },
    });
    const editedDraft = flow({
      id: "edited",
      draft_graph: graph({
        event: "pr_opened",
        filter: { scope: "all", repos: ["acme/web"] },
      }),
      published_version: {
        id: "v1",
        flow_id: "edited",
        version_number: 1,
        graph: published,
        created_at: "2026-11-01T00:00:00.000Z",
      },
    });
    expect(filterAutomations([editedDraft], "all", "acme/web")).toHaveLength(1);
    expect(filterAutomations([editedDraft], "all", "acme/api")).toHaveLength(1);
  });

  it("should match the GitHub accounts an automation runs for", () => {
    const accounts = [
      { installationId: 101, login: "webrenew", accountType: "Organization" },
      { installationId: 202, login: "alex", accountType: "User" },
    ];
    const pinned = flow({
      id: "pinned",
      installation_id: 202,
      source_kind: "schedule",
      draft_graph: graph({ event: "schedule" }),
    });
    const multi = flow({
      id: "multi",
      draft_graph: graph({
        event: "pr_opened",
        filter: { scope: "all", installationIds: [101] },
      }),
    });
    const everyAccount = flow({ id: "every" });
    const search = (query: string) =>
      filterAutomations(
        [pinned, multi, everyAccount],
        "all",
        query,
        accounts
      ).map((f) => f.id);

    expect(search("ALEX")).toEqual(["pinned", "every"]);
    expect(search("webrenew")).toEqual(["multi", "every"]);
    // Without connected accounts the search still works on the rest.
    expect(filterAutomations([pinned], "all", "alex").map((f) => f.id)).toEqual(
      []
    );
  });

  it("should match the search case-insensitively against name and description", () => {
    const described = { ...draft, description: "Weekly REPORT to Slack" };
    expect(
      filterAutomations([live, described], "all", "report").map((f) => f.id)
    ).toEqual(["draft"]);
    expect(
      filterAutomations(flows, "all", "  PAUSED ").map((f) => f.id)
    ).toEqual(["paused"]);
  });
});

describe("automationTriggerLabel", () => {
  it("should prefix GitHub events and name Dependabot-only triggers", () => {
    expect(automationTriggerLabel(live)).toBe("GitHub · PR opened");
    expect(
      automationTriggerLabel(
        flow({
          draft_graph: graph({
            event: "pr_opened",
            filter: { scope: "all", authorFilter: "dependabot_only" },
          }),
        })
      )
    ).toBe("Dependabot PR");
  });

  it("should label non-GitHub triggers by their event alone", () => {
    expect(
      automationTriggerLabel(
        flow({
          source_kind: "schedule",
          draft_graph: graph({ event: "schedule" }),
        })
      )
    ).toBe("Schedule");
  });

  it("should prefer the published graph over the draft", () => {
    const published = flow({
      source_kind: "slack",
      draft_graph: graph({ event: "schedule" }),
      published_version: {
        id: "v1",
        flow_id: "flow-1",
        version_number: 3,
        graph: graph({ event: "slack_mention" }),
        created_at: "2026-11-01T00:00:00.000Z",
      },
    });
    expect(automationTriggerLabel(published)).toBe("Slack mention");
  });
});

describe("automationSummaryLine", () => {
  it("should show version, node count, and the single scoped repository", () => {
    const scoped = flow({
      published_version: {
        id: "v1",
        flow_id: "flow-1",
        version_number: 2,
        graph: graph({
          event: "pr_opened",
          filter: { scope: "all", repos: ["acme/web"] },
        }),
        created_at: "2026-11-01T00:00:00.000Z",
      },
    });
    expect(automationSummaryLine(scoped, "acme")).toBe(
      "v2 · 3 nodes · acme/web"
    );
  });

  it("should count several repositories and fall back to the account", () => {
    const many = flow({
      draft_graph: graph(
        { event: "push", filter: { scope: "all", repos: ["a/b", "a/c"] } },
        0
      ),
    });
    expect(automationSummaryLine(many)).toBe("draft · 1 node · 2 repos");
    expect(automationSummaryLine(draft, "acme")).toBe("draft · 3 nodes · acme");
    expect(automationSummaryLine(draft)).toBe("draft · 3 nodes");
  });
});

describe("splitAutomationName", () => {
  it("should split a name at its first middle-dot separator", () => {
    expect(splitAutomationName("PR review · blackbox")).toEqual({
      base: "PR review",
      suffix: "blackbox",
    });
    expect(splitAutomationName("Sync · docs · nightly")).toEqual({
      base: "Sync",
      suffix: "docs · nightly",
    });
  });

  it("should keep a name without a separator whole", () => {
    expect(splitAutomationName("Weekly repo health")).toEqual({
      base: "Weekly repo health",
      suffix: null,
    });
    expect(splitAutomationName("· leading")).toEqual({
      base: "· leading",
      suffix: null,
    });
  });
});

describe("formatRunCostUsd", () => {
  it("should show cents, keep sub-cent values nonzero, and dash missing costs", () => {
    expect(formatRunCostUsd(0.184)).toBe("$0.18");
    expect(formatRunCostUsd(0.0042)).toBe("$0.0042");
    expect(formatRunCostUsd(0)).toBe("$0.00");
    expect(formatRunCostUsd(null)).toBe("—");
  });
});

describe("automationRowIcon", () => {
  it("should lead with a failure or a warning while it needs attention", () => {
    expect(automationRowIcon(failing)).toBe("fail");
    expect(automationRowIcon({ ...live, last_run_repairable: true })).toBe(
      "warn"
    );
  });

  it("should follow the latest run while live, with a dashed ring before any run", () => {
    expect(automationRowIcon({ ...live, last_run_status: "success" })).toBe(
      "done"
    );
    expect(automationRowIcon({ ...live, last_run_status: "running" })).toBe(
      "run"
    );
    expect(automationRowIcon(live)).toBe("queued");
  });

  it("should keep a failure older than the attention window in Live with a fail glyph", () => {
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000).toISOString();
    const stale = { ...failing, last_run_started_at: eightDaysAgo };
    expect(automationNeedsAttention(stale)).toBe(false);
    expect(automationRowIcon(stale)).toBe("fail");
  });

  it("should show paused and draft otherwise", () => {
    expect(automationRowIcon(paused)).toBe("paused");
    expect(automationRowIcon(draft)).toBe("draft");
  });
});

describe("runOutcomeIcon", () => {
  it("should map a run status to its glyph, with a dashed ring for none", () => {
    expect(runOutcomeIcon("success")).toBe("done");
    expect(runOutcomeIcon("failed")).toBe("fail");
    expect(runOutcomeIcon("pending")).toBe("run");
    expect(runOutcomeIcon("cancelled")).toBe("queued");
    expect(runOutcomeIcon(null)).toBe("queued");
  });
});
