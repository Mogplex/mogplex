import { expect, test, type Page } from "@playwright/test";
import type { FlowEdge } from "../../lib/types";
import {
  primaryModifier,
  stubFlowsPage,
} from "./helpers/flows-pane-keyboard-fixtures";
import {
  buildFlowRun,
  stubFlowNodeDisplays,
  stubFlowRuns,
} from "./helpers/flows-canvas-fixtures";

// start -> Reviewer A -> Reviewer B -> end, from the keyboard fixtures.
const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);

function links(edges: FlowEdge[]) {
  return edges
    .map(
      (edge) =>
        `${edge.source}${edge.sourceHandle ? `:${edge.sourceHandle}` : ""}>${edge.target}`
    )
    .sort();
}

async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/alex/automations/flow-1");
  await page.waitForLoadState("networkidle");
  await expect(canvasNode(page, "agent-a")).toBeVisible();
}

test("agent nodes state their contract and label their ports", async ({
  page,
}) => {
  await stubFlowsPage(page);
  await stubFlowRuns(page, [
    buildFlowRun({
      id: "job-1",
      nodeRuns: [{ node_id: "agent-a", status: "success" }],
    }),
  ]);
  await openEditor(page);

  const agent = canvasNode(page, "agent-a");
  await expect(agent).toContainText("Agent · Review");
  await expect(page.getByTestId("flow-node-contract-agent-a")).toHaveText(
    /Mogplex · minimax\/minimax-m2\.5\s*0 skills\s*writes review → trigger repo/
  );
  await expect(agent).toContainText("1m 04s");
  await expect(agent).toContainText("→ done");
  await expect(agent).toContainText("→ on error");
  // The error port is a small labelled handle, not a red cap on the card.
  await expect(
    agent.locator('.react-flow__handle[data-handleid="error"]')
  ).toHaveClass(/flows-node-handle-error/);
});

test("hovering an edge offers to insert a node into it", async ({ page }) => {
  const { getFlow } = await stubFlowsPage(page);
  await openEditor(page);

  const insert = page.getByTestId("flow-edge-insert-edge-2");
  await expect(insert).toHaveCount(0);
  await page
    .getByTestId("flow-edge-edge-2")
    .locator(".react-flow__edge-interaction")
    .hover();
  await expect(insert).toBeVisible();
  await expect(page.getByRole("tooltip")).toHaveText("Insert node · Tab");

  await insert.click();
  await page.getByTestId("flow-context-edge-add-delay").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);

  await page.keyboard.press(`${primaryModifier}+S`);
  await expect
    .poll(() =>
      links(getFlow().draft_graph.edges as FlowEdge[]).filter((link) =>
        link.includes("delay")
      )
    )
    .toEqual([
      expect.stringMatching(/^agent-a>delay-/),
      expect.stringMatching(/^delay-.*>agent-b$/),
    ]);
});

test("Tab opens the node picker after the selection and splices the new node in", async ({
  page,
}) => {
  const { getFlow } = await stubFlowsPage(page);
  await openEditor(page);

  await canvasNode(page, "agent-b").click();
  await expect(page.getByTestId("flows-inspector-header")).toContainText(
    "Reviewer B"
  );
  await page.keyboard.press("Tab");
  const picker = page.getByRole("menu", { name: "Insert after" });
  await expect(picker).toBeVisible();
  await expect(
    picker.getByRole("menuitem", { name: "Insert agent" })
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(picker.getByRole("menuitem").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");

  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await page.keyboard.press(`${primaryModifier}+S`);
  await expect
    .poll(() => {
      const edges = getFlow().draft_graph.edges as FlowEdge[];
      const inserted = edges.find((edge) => edge.source === "agent-b")?.target;
      return Boolean(
        inserted?.startsWith("agent-") &&
        edges.some((edge) => edge.source === inserted && edge.target === "end")
      );
    })
    .toBe(true);
});

test("deleting a node reconnects the path, and arrows nudge the selection", async ({
  page,
}) => {
  const { getFlow } = await stubFlowsPage(page);
  await openEditor(page);

  const agentB = canvasNode(page, "agent-b");
  await agentB.click();
  const before = await agentB.boundingBox();
  await page.keyboard.press("ArrowDown");
  await expect
    .poll(async () => (await agentB.boundingBox())!.y)
    .toBeGreaterThan(before!.y);

  await canvasNode(page, "agent-a").click();
  await page.keyboard.press("Backspace");
  await expect(page.locator(".react-flow__node")).toHaveCount(3);

  await page.keyboard.press(`${primaryModifier}+S`);
  await expect
    .poll(() => links(getFlow().draft_graph.edges as FlowEdge[]))
    .toEqual(["agent-b>end", "start>agent-b"]);
});

test("the Layout menu lays the graph out vertically and back", async ({
  page,
}) => {
  await stubFlowsPage(page);
  await openEditor(page);

  const ids = ["start", "agent-a", "agent-b", "end"];
  const boxes = () =>
    Promise.all(
      ids.map(async (id) => (await canvasNode(page, id).boundingBox())!)
    );

  await page.getByTestId("flow-layout-menu").click();
  await page.getByTestId("flow-layout-vertical").click();
  await expect
    .poll(async () => {
      const b = await boxes();
      return b.every((box, index) => index === 0 || box.y > b[index - 1].y);
    })
    .toBe(true);

  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.getByTestId("flow-layout-menu").click();
  await page.getByTestId("flow-layout-horizontal").click();
  await expect
    .poll(async () => {
      const b = await boxes();
      return b.every((box, index) => index === 0 || box.x > b[index - 1].x);
    })
    .toBe(true);
});

test("runs collapse to one strip under the canvas and expand to the recent list", async ({
  page,
}) => {
  await stubFlowsPage(page);
  await stubFlowRuns(page, [
    buildFlowRun({
      id: "job-1",
      nodeRuns: [{ node_id: "agent-a", status: "success" }],
    }),
    buildFlowRun({
      id: "job-0",
      status: "failed",
      cost_usd: 0.11,
      created_at: "2026-12-01T19:00:00.000Z",
    }),
  ]);
  await openEditor(page);

  const strip = page.getByTestId("flow-execution-log");
  await expect(strip).toContainText("Last run");
  await expect(strip).toContainText("success");
  await expect(strip).toContainText("1 step");
  await expect(strip).toContainText("1m 12s");
  await expect(strip).toContainText("$0.18");
  await expect(page.getByRole("list", { name: "Recent runs" })).toHaveCount(0);

  await page.getByRole("button", { name: "Expand runs" }).click();
  const recent = page.getByRole("list", { name: "Recent runs" });
  await expect(recent.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByTestId("flow-runs-strip-run-job-0")).toContainText(
    "$0.11"
  );
});

test("an agent without an error route offers Add error handler, and the inspector tracks it", async ({
  page,
}) => {
  const { getFlow } = await stubFlowsPage(page);
  await openEditor(page);

  await canvasNode(page, "agent-a").click();
  const onError = page.getByRole("radiogroup", { name: "On error" });
  await expect(
    onError.getByRole("radio", { name: "Stop run" })
  ).toHaveAttribute("aria-checked", "true");

  await page.getByTestId("flow-add-error-handler-agent-a").click();
  const picker = page.getByRole("menu", { name: "Add error handler" });
  await picker
    .getByTestId("flow-context-append-add-action-slack.send_message")
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);

  await canvasNode(page, "agent-a").click();
  await expect(
    onError.getByRole("radio", { name: "Route to handler" })
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("flow-add-error-handler-agent-a")).toHaveCount(
    0
  );

  await page.keyboard.press(`${primaryModifier}+S`);
  await expect
    .poll(() =>
      links(getFlow().draft_graph.edges as FlowEdge[]).filter((link) =>
        link.startsWith("agent-a:error>action-")
      )
    )
    .toHaveLength(1);
});

test("selecting a node keeps the view where the user left it", async ({
  page,
}) => {
  await stubFlowsPage(page);
  await openEditor(page);

  const viewport = page.locator(".react-flow__viewport");
  const transform = () =>
    viewport.evaluate((element) => (element as HTMLElement).style.transform);
  await page.getByRole("button", { name: /zoom in/i }).click();
  await expect.poll(transform).toContain("scale(");
  // Let the zoom animation settle before taking the reference.
  let settled = "";
  await expect
    .poll(async () => {
      const previous = settled;
      settled = await transform();
      return settled === previous;
    })
    .toBe(true);

  await canvasNode(page, "agent-a").click();
  await expect(page.getByTestId("flows-inspector-header")).toContainText(
    "Reviewer A"
  );
  // Two animation frames and a fit would have run by now.
  await page.waitForTimeout(600);
  expect(await transform()).toBe(settled);
});

test("the docked inspector shows the automation when nothing is selected", async ({
  page,
}) => {
  await stubFlowsPage(page);
  await openEditor(page);

  const inspector = page.getByRole("complementary", { name: "Inspector" });
  await expect(inspector).toContainText("Automation");
  await expect(inspector.getByLabel("Name", { exact: true })).toHaveValue(
    "Review Flow"
  );

  await canvasNode(page, "agent-a").click();
  await expect(page.getByTestId("flows-inspector-header")).toContainText(
    "Agent · Review"
  );
  await expect(inspector.getByLabel("Name", { exact: true })).toHaveValue(
    "Reviewer A"
  );

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("flows-inspector-header")).toContainText(
    "Automation"
  );
});

test("nodes render the replay and proposal variants", async ({ page }) => {
  const { getFlow } = await stubFlowsPage(page);
  // A newer live run must not overwrite the run a replay attached.
  await stubFlowRuns(page, [
    buildFlowRun({
      id: "job-1",
      nodeRuns: [{ node_id: "agent-a", status: "success" }],
    }),
  ]);
  await stubFlowNodeDisplays(page, getFlow, {
    start: {
      variant: "done",
      lastRun: { status: "success", durationMs: 2_000, costUsd: null },
    },
    "agent-a": {
      variant: "fail",
      lastRun: { status: "failed", durationMs: 48_000, costUsd: 0.11 },
    },
    "agent-b": { variant: "ghost" },
    end: { variant: "skip" },
  });
  await openEditor(page);

  await expect(
    canvasNode(page, "start").locator(".flows-node-card")
  ).toHaveAttribute("data-variant", "done");
  const failed = canvasNode(page, "agent-a").locator(".flows-node-card");
  await expect(failed).toHaveAttribute("data-variant", "fail");
  await expect(failed).toContainText("failed · 48s · $0.11");
  await expect(canvasNode(page, "agent-b")).toContainText("+ Agent · Review");
  await expect(canvasNode(page, "agent-b")).toContainText("new");
  await expect(canvasNode(page, "end").locator(".flows-node-card")).toHaveCSS(
    "opacity",
    "0.45"
  );
});
