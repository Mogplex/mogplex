import { openCanvasMenu } from "./helpers/flows-canvas-menu";
import { expect, test, type Page } from "@playwright/test";
import {
  notifyPatchGraph,
  savedNodeIds,
  setupPatchEditor,
  stubAssistantTurns,
} from "./helpers/flows-assistant-patch-fixtures";
import { fulfillJson } from "./helpers/flows-pane-theme-fixtures";

// A 1x1 PNG, so the pasted thumbnail is a real image.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const models = [
  {
    id: "minimax/minimax-m2.5",
    provider: "minimax",
    name: "MiniMax M2.5",
    context_length: 200000,
    capabilities: ["text"],
    is_available: true,
  },
  {
    id: "openai/gpt-5.2",
    provider: "openai",
    name: "GPT-5.2",
    context_length: 400000,
    capabilities: ["text", "vision"],
    is_available: true,
  },
];

type FilePart = {
  type: "file";
  mediaType: string;
  filename?: string;
  url: string;
};
type ChatBody = {
  model?: string;
  messages: Array<{ role: string; parts: Array<{ type: string }> }>;
};

/** Pastes an image the way a screenshot lands on the clipboard. */
async function pasteImage(page: Page, testId: string) {
  await page.getByTestId(testId).evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      })
    );
  }, PNG_BASE64);
}

function fileParts(body: ChatBody | undefined): FilePart[] {
  const user = body?.messages.find((message) => message.role === "user");
  return (user?.parts ?? []).filter(
    (part): part is FilePart => part.type === "file"
  );
}

test.describe("Automation assistant composer", () => {
  test("should send attached and pasted files with the picked model", async ({
    page,
  }) => {
    await setupPatchEditor(page, "light");
    await page.route("**/api/models", (route) =>
      fulfillJson(route, {
        models,
        catalog: models.map((model) => ({ ...model, is_enabled: true })),
        default_model: "minimax/minimax-m2.5",
      })
    );
    const requests = (await stubAssistantTurns(page, [
      { summary: "Post to #ops on failure.", graph: notifyPatchGraph },
    ])) as unknown as ChatBody[];
    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-assistant-toggle").click();

    const composer = page.getByTestId("flow-assistant-composer");
    const send = page.getByTestId("flow-assistant-send");
    const modelChip = page.getByTestId("flow-assistant-model");
    // Starts on the account default, with nothing to send yet.
    await expect(modelChip).toHaveAttribute(
      "data-value",
      "minimax/minimax-m2.5"
    );
    await expect(send).toBeDisabled();

    // Attach through the file input, then paste a screenshot.
    await page.getByTestId("flow-assistant-file-input").setInputFiles([
      {
        name: "notes.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Only alert on build errors."),
      },
      {
        name: "extra.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("not needed"),
      },
    ]);
    await pasteImage(page, "flow-assistant-input");
    const chips = page.getByTestId("flow-assistant-attachment");
    await expect(chips).toHaveCount(3);
    await expect(
      chips.filter({ hasText: "pasted.png" }).locator("img")
    ).toBeVisible();

    // A chip comes off before sending.
    await page.getByRole("button", { name: "Remove extra.txt" }).click();
    await expect(chips).toHaveCount(2);
    await expect(chips.filter({ hasText: "extra.txt" })).toHaveCount(0);

    // Pick a different model for this request.
    await modelChip.click();
    await page.getByRole("option", { name: /GPT-5\.2/ }).click();
    await expect(modelChip).toHaveAttribute("data-value", "openai/gpt-5.2");

    const input = page.getByTestId("flow-assistant-input");
    await input.fill("Post the failure screenshot to #ops.");
    await expect(send).toBeEnabled();
    await input.press("Enter");
    await expect(composer).toHaveAttribute("data-state", "pending");

    expect(requests).toHaveLength(1);
    expect(requests[0]?.model).toBe("openai/gpt-5.2");
    const parts = fileParts(requests[0]);
    expect(parts.map((part) => [part.mediaType, part.filename])).toEqual([
      ["text/plain", "notes.txt"],
      ["image/png", "pasted.png"],
    ]);
    expect(parts[0]?.url).toBe(
      `data:text/plain;base64,${Buffer.from("Only alert on build errors.").toString("base64")}`
    );
    expect(parts[1]?.url).toBe(`data:image/png;base64,${PNG_BASE64}`);

    // Sent files leave the composer and stay with the request they went with.
    await expect(
      page
        .getByTestId("flow-assistant-input-box")
        .getByTestId("flow-assistant-attachment")
    ).toHaveCount(0);
    await expect(page.getByTestId("flow-assistant-request")).toContainText(
      "notes.txt"
    );
  });

  test("answers questions and keeps the explanation available for follow-ups", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    const requests = await stubAssistantTurns(page, [
      { summary: "The Apply step timed out.", graph: null },
      { summary: "It also timed out yesterday.", graph: null },
    ]);
    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-assistant-toggle").click();
    const input = page.getByTestId("flow-assistant-input");
    await input.fill("Why is this failing so much?");
    await input.press("Enter");
    await expect(page.getByTestId("flow-assistant-reply")).toHaveText(
      "The Apply step timed out."
    );
    await expect(page.getByTestId("flow-assistant-accept")).toHaveCount(0);
    await input.fill("When else did that happen?");
    await input.press("Enter");
    await expect(page.getByTestId("flow-assistant-reply")).toHaveText([
      "The Apply step timed out.",
      "It also timed out yesterday.",
    ]);
    expect(requests[1]?.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
      "user",
    ]);
  });

  for (const direct of [false, true]) {
    test(
      direct
        ? "acts on a direct instruction in chat"
        : "discusses a change and acts when the user agrees",
      async ({ page }) => {
        const { getFlow } = await setupPatchEditor(page, "dark");
        const discussion = {
          summary: "I can notify #ops when review fails. Should I add that?",
          graph: null,
        };
        const edit = {
          summary: "Added the failure notification.",
          graph: notifyPatchGraph,
          action: "apply" as const,
        };
        await stubAssistantTurns(page, direct ? [edit] : [discussion, edit]);
        await page.goto("/alex/automations/flow-1");
        await page.getByTestId("flow-assistant-toggle").click();
        const input = page.getByTestId("flow-assistant-input");
        if (!direct) {
          await input.fill("What could we do about missed failures?");
          await input.press("Enter");
          await expect(page.getByTestId("flow-assistant-reply")).toHaveText(
            discussion.summary
          );
          await expect(page.getByTestId("flow-assistant-accept")).toHaveCount(
            0
          );
          expect(savedNodeIds(getFlow().draft_graph)).not.toContain(
            "notify-ops"
          );
        }
        await input.fill(
          direct ? "Add the failure notification." : "Yes, go ahead."
        );
        await input.press("Enter");
        await expect
          .poll(() => savedNodeIds(getFlow().draft_graph))
          .toContain("notify-ops");
        await expect(page.getByTestId("flow-assistant-accept")).toHaveCount(0);
        await page.getByText("View applied changes").click();
        await expect(
          page.getByRole("list", { name: "Applied changes" })
        ).toContainText("Add Notify #ops");
        await expect(input).toBeEnabled();
        // Undo from the canvas menu takes the applied patch back out.
        const menu = await openCanvasMenu(page);
        await menu.getByTestId("flow-context-undo").click();
        await expect
          .poll(() => savedNodeIds(getFlow().draft_graph))
          .not.toContain("notify-ops");
      }
    );
  }

  test("preserves a manual edit made while the assistant was working", async ({
    page,
  }) => {
    const { getFlow } = await setupPatchEditor(page, "dark");
    await stubAssistantTurns(page, [
      { action: "apply", graph: notifyPatchGraph, summary: "Add the alert." },
    ]);
    const gate = Promise.withResolvers<void>();
    await page.route("**/api/flows/flow-1/chat", async (route) => {
      await gate.promise;
      await route.fallback();
    });
    await page.goto("/alex/automations/flow-1");
    await page.getByRole("button", { name: "Collapse node palette" }).click();
    await page.getByTestId("flow-assistant-toggle").click();
    const input = page.getByTestId("flow-assistant-input");
    await input.fill("Add a notification.");
    await input.press("Enter");
    try {
      await expect(page.getByTestId("flow-assistant-stop")).toBeVisible();
      await page
        .getByTestId("flow-node-library")
        .getByRole("button", { name: "Add Wait" })
        .click();
    } finally {
      gate.resolve();
    }
    await expect(page.getByTestId("flow-assistant-reply").last()).toContainText(
      "The canvas changed"
    );
    await expect
      .poll(() =>
        getFlow().draft_graph.nodes.some((node) => node.type === "delay")
      )
      .toBe(true);
    expect(savedNodeIds(getFlow().draft_graph)).not.toContain("notify-ops");
  });

  test("should pin the automation chat at the inspector's foot and focus it with the shortcut", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/alex/automations/flow-1");

    // There without opening anything, and not stealing focus on load.
    const composer = page.getByTestId("flow-assistant-composer");
    const input = page.getByTestId("flow-assistant-input");
    await expect(composer).toBeVisible();
    await expect(composer).toContainText("Automation chat");
    await expect(input).not.toBeFocused();
    const inspector = (await page.locator(".flows-inspector").boundingBox())!;
    const box = (await composer.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(inspector.x);
    expect(box.y + box.height).toBeGreaterThan(
      inspector.y + inspector.height - 40
    );

    await page
      .locator(".react-flow__pane")
      .click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("ControlOrMeta+i");
    await expect(input).toBeFocused();
  });

  test("should still minimize the docked inspector after the shortcut opened the chat", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    // Wide enough that the inspector docks and can minimize.
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/alex/automations/flow-1");

    await page
      .locator(".react-flow__pane")
      .click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("ControlOrMeta+i");
    await expect(page.getByTestId("flow-assistant-input")).toBeFocused();

    await page.getByRole("button", { name: "Minimize inspector" }).click();
    await expect(
      page.getByRole("button", { name: "Expand inspector" })
    ).toBeVisible();
    await expect(page.getByTestId("flows-right-sheet")).toBeHidden();
  });

  test("should open the phone sheet on the chat with the shortcut", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/alex/automations/flow-1");
    await expect(page.locator(".react-flow__node").first()).toBeVisible();

    await page.keyboard.press("ControlOrMeta+i");
    await expect(page.getByTestId("flow-assistant-input")).toBeFocused();
  });

  test("should not pull focus into the phone chat later after the shortcut found it busy", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    // Hold the chat's reply so the input stays busy until released.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/flows/flow-1/chat", async (route) => {
      await held;
      await route.fulfill({ status: 500, body: "{}" });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/alex/automations/flow-1");
    await expect(page.locator(".react-flow__node").first()).toBeVisible();

    const sheet = page.getByTestId("flows-right-sheet");
    const input = page.getByTestId("flow-assistant-input");
    try {
      await page.keyboard.press("ControlOrMeta+i");
      await expect(input).toBeFocused();
      await input.fill("Post to #ops when the review fails.");
      await input.press("Enter");
      await expect(input).toBeDisabled();
      await sheet.getByRole("button", { name: "Close inspector" }).click();
      await expect(sheet).toHaveAttribute("data-state", "closed");

      // The shortcut opens the sheet, but there is nothing to focus yet.
      await page.keyboard.press("ControlOrMeta+i");
      await expect(sheet).toHaveAttribute("data-state", "open");
      await expect(input).not.toBeFocused();
      await sheet.getByRole("button", { name: "Close inspector" }).click();
      await expect(sheet).toHaveAttribute("data-state", "closed");
      release();
      await expect(input).toBeEnabled();

      // Opening the sheet from a node later leaves focus alone.
      await page.locator(".react-flow__node").first().click();
      await expect(sheet).toHaveAttribute("data-state", "open");
      await expect(page.getByTestId("flows-inspector-title")).toBeVisible();
      await expect(input).not.toBeFocused();
      // Closing the phone sheet leaves the docked inspector's saved
      // preference alone.
      expect
        .soft(
          await page.evaluate(() =>
            window.localStorage.getItem("mplex.flows.inspectorCollapsed")
          )
        )
        .not.toBe("true");
    } finally {
      release();
    }
  });

  test("should clear pending files with Escape before leaving the pinned chat", async ({
    page,
  }) => {
    await setupPatchEditor(page, "dark");
    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-assistant-toggle").click();

    await pasteImage(page, "flow-assistant-input");
    await expect(page.getByTestId("flow-assistant-attachment")).toHaveCount(1);
    await expect(page.getByTestId("flow-assistant-send")).toBeEnabled();

    const input = page.getByTestId("flow-assistant-input");
    await input.press("Escape");
    await expect(page.getByTestId("flow-assistant-attachment")).toHaveCount(0);
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();
    await expect(input).toBeFocused();
    // On an empty field Escape hands focus back to the canvas; the chat is
    // pinned in the inspector, so it stays where it is.
    await input.press("Escape");
    await expect(input).not.toBeFocused();
    await expect(page.getByTestId("flow-assistant-composer")).toBeVisible();
  });
});
