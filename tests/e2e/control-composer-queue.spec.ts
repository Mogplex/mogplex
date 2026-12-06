import { expect, test, type Route } from "@playwright/test";
import type { UIMessage } from "ai";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  mockBaseChrome,
  mockControlSessionBootstrap,
  modelId,
} from "./helpers/automation-control-plane-fixtures";

function streamReply(route: Route, id: string, text: string) {
  return route.fulfill({
    contentType: "text/event-stream",
    headers: { "x-vercel-ai-ui-message-stream": "v1" },
    body:
      [
        { type: "start" },
        { type: "text-start", id },
        { type: "text-delta", id, delta: text },
        { type: "text-end", id },
        {
          type: "message-metadata",
          messageMetadata: {
            context: { model: modelId, inputTokens: 10_000, outputTokens: 240 },
          },
        },
        { type: "finish", finishReason: "stop" },
      ]
        .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
        .join("") + "data: [DONE]\n\n",
  });
}

function lastUserText(route: Route) {
  const { messages } = route.request().postDataJSON() as {
    messages: UIMessage[];
  };
  const last = messages.findLast((message) => message.role === "user");
  return last?.parts.find((part) => part.type === "text")?.text ?? null;
}

test("a message typed during a running turn is queued, cancellable, and sent when the turn ends", async ({
  page,
}) => {
  await enableScopedE2EAuth(page);
  await mockBaseChrome(page);
  await mockControlSessionBootstrap(page);
  const firstTurn = Promise.withResolvers<void>();
  const sent: Array<string | null> = [];
  await page.route("**/api/control/chat", async (route) => {
    sent.push(lastUserText(route));
    if (sent.length === 1) {
      await firstTurn.promise;
      return streamReply(route, "first", "Repository checked.");
    }
    return streamReply(route, "second", "Docs checked too.");
  });

  await page.goto(scopedPath("control"));
  await page
    .getByPlaceholder("Ask anything or run a command...")
    .fill("check this repo");
  await page.getByRole("button", { name: "Start session" }).click();

  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(stop).toBeVisible();
  const meter = page.getByTestId("control-context-meter");
  await expect(meter).toHaveAttribute(
    "aria-label",
    "Context usage not reported yet"
  );
  await expect(meter).toHaveText("– context");
  await meter.hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "Context usage not reported yet"
  );

  const composer = page.getByPlaceholder(
    "Ask for follow-up changes or attach images"
  );
  await expect(composer).toBeEnabled();
  await expect(page.getByRole("button", { name: "Attach file" })).toBeEnabled();
  await composer.fill("Drop this one");
  await composer.press("Enter");
  await composer.fill("Also check the docs");
  await page.getByRole("button", { name: "Queue message" }).click();
  await expect(composer).toHaveValue("");

  const queued = page.getByTestId("control-queued-message");
  await expect(queued).toHaveCount(2);
  await expect(queued.first()).toContainText("Queued");
  await queued
    .filter({ hasText: "Drop this one" })
    .getByRole("button", { name: "Cancel queued message" })
    .click();
  await expect(queued).toHaveCount(1);
  await expect(queued).toContainText("Also check the docs");
  await expect(stop).toBeVisible();
  expect(sent).toEqual(["check this repo"]);

  firstTurn.resolve();

  await expect(
    page.getByText("Docs checked too.", { exact: true })
  ).toBeVisible();
  await expect(queued).toHaveCount(0);
  await expect(
    page
      .getByRole("log", { name: "Conversation" })
      .getByText("Also check the docs", {
        exact: true,
      })
  ).toBeVisible();
  expect(sent).toEqual(["check this repo", "Also check the docs"]);

  await meter.hover();
  await expect(meter).toHaveAttribute("aria-label", "Context used: 8%");
  await expect(meter).toHaveText("8% context");
  await expect(page.getByRole("tooltip")).toContainText("Context used: 8%");
});
