import { expect, test, type Page } from "@playwright/test";
import { stubFlowsPage } from "./helpers/flows-pane-keyboard-fixtures";

// start -> Reviewer A -> Reviewer B -> end, from the keyboard fixtures.
const canvasNode = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"] .flows-node-card`);

/** At 1440×900 the palette and the inspector both dock beside the canvas. */
async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/alex/automations/flow-1");
  await page.waitForLoadState("networkidle");
  await expect(canvasNode(page, "start")).toBeVisible();
  await expect(page.getByTestId("flow-node-library")).not.toHaveAttribute(
    "data-collapsed",
    "true"
  );
  await expect(page.getByTestId("flows-right-sheet")).toBeVisible();
}

/** Ids of the nodes that are not wholly inside the canvas pane. */
async function nodesOutsidePane(page: Page, ids: string[]) {
  const pane = await page.locator(".react-flow").boundingBox();
  if (!pane) return ids;
  const outside: string[] = [];
  for (const id of ids) {
    const box = await canvasNode(page, id).boundingBox();
    const inside =
      box !== null &&
      box.x >= pane.x &&
      box.y >= pane.y &&
      box.x + box.width <= pane.x + pane.width &&
      box.y + box.height <= pane.y + pane.height;
    if (!inside) outside.push(id);
  }
  return outside;
}

/** The canvas zoom, read from the viewport transform React Flow writes. */
async function canvasZoom(page: Page) {
  const transform = await page
    .locator(".react-flow__viewport")
    .evaluate((element) => (element as HTMLElement).style.transform);
  const scale = /scale\(([\d.]+)\)/.exec(transform)?.[1];
  return scale ? Number(scale) : Number.NaN;
}

test.describe("Canvas fit", () => {
  test("first load opens at a readable zoom, on the graph's first node", async ({
    page,
  }) => {
    await stubFlowsPage(page);
    // At 1280px the canvas is about 650px wide, where a whole-graph fit of
    // this four-node chain would shrink it to about 50%.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/alex/automations/flow-1");
    await expect(canvasNode(page, "start")).toBeVisible();

    // The opening fit is capped at 100% and held at 80%, so the 232px cards
    // stay legible; a graph too wide for that opens on its top-left corner.
    await expect.poll(() => canvasZoom(page)).toBeGreaterThanOrEqual(0.8);
    expect(await canvasZoom(page)).toBeLessThanOrEqual(1);
    await expect.poll(() => nodesOutsidePane(page, ["start"])).toEqual([]);
    const card = await canvasNode(page, "start").boundingBox();
    expect(card?.width ?? 0).toBeGreaterThanOrEqual(232 * 0.8 - 1);
  });

  test("Fit to screen still frames the whole graph", async ({ page }) => {
    await stubFlowsPage(page);
    await openEditor(page);
    await page
      .getByTestId("flow-canvas-zoom")
      .getByRole("button", { name: "View options" })
      .click();
    await page.getByRole("menuitem", { name: "Fit to screen" }).click();

    await expect
      .poll(() => nodesOutsidePane(page, ["start", "end"]))
      .toEqual([]);
  });

  test("a two-node graph is fitted without being enlarged", async ({
    page,
  }) => {
    const { getFlow } = await stubFlowsPage(page);
    const graph = getFlow().draft_graph;
    graph.nodes = graph.nodes.filter(
      (node) => node.id === "start" || node.id === "agent-a"
    );
    graph.edges = graph.edges.filter((edge) => edge.id === "edge-1");
    await openEditor(page);

    await expect
      .poll(() => nodesOutsidePane(page, ["start", "agent-a"]))
      .toEqual([]);
    expect(await canvasZoom(page)).toBeLessThanOrEqual(1);
  });
});
