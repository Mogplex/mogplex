import { expect, test } from "@playwright/test";
import { controlTranscriptDatabase } from "../support/control-transcript-database";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  fulfillJson,
  mockBaseChrome,
  mockControlSessionBootstrap,
} from "./helpers/automation-control-plane-fixtures";

// MOGPLEX-1X: when the cancel endpoint failed, Stop rejected a promise nothing
// awaited and the operator saw no change while the agent kept running.
test("Stop shows a failure on the session when the run cannot be cancelled", async ({
  page,
}) => {
  const f = await controlTranscriptDatabase();
  let cancellations = 0;
  try {
    await enableScopedE2EAuth(page);
    await mockBaseChrome(page);
    await mockControlSessionBootstrap(page);
    await page.route("**/api/control/sessions**", async (route) => {
      const saved = await f.save([]);
      await fulfillJson(
        route,
        new URL(route.request().url()).searchParams.has("id") ? saved : [saved]
      );
    });
    await page.route("**/api/control/turns?**", async (route) =>
      fulfillJson(route, {
        sessionId: f.sessionId,
        messages: (await f.save([])).messages,
        call: { id: "running-call", status: "streaming", error: null },
      })
    );
    await page.route(
      "**/api/observability/calls/running-call/cancel",
      async (route) => {
        cancellations++;
        await fulfillJson(route, { error: "Cancel failed" }, 500);
      }
    );

    await page.goto(`${scopedPath("control")}?mission=${f.sessionId}`);
    await page.getByRole("button", { name: "Stop", exact: true }).click();

    await expect(
      page.getByText("Could not stop the agent. Try again.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Stop", exact: true })
    ).toBeVisible();
    expect(cancellations).toBe(1);
  } finally {
    await f.db.close();
  }
});
