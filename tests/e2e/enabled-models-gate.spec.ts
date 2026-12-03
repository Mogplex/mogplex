import { expect, test, type Route } from "@playwright/test";
import { enableScopedE2EAuth, scopedPath } from "./helpers/auth";
import {
  initializeTrackedEvents,
  mockActivationFlow,
} from "./helpers/activation-fixtures";
import {
  fulfillJson,
  modelId as enabledModelId,
} from "./helpers/automation-control-plane-fixtures";
import { mockRecoveryChrome } from "./helpers/control-recovery-fixtures";
import { setupPatchEditor } from "./helpers/flows-assistant-patch-fixtures";
import {
  ModelNotEnabledError,
  modelNotEnabledMessage,
  modelNotEnabledResponse,
} from "../../lib/models/model-not-enabled";

const DISABLED_MODEL = "openai/gpt-5.2";

/**
 * Answers the way the interactive routes do when the requested model was
 * turned off after the composer loaded its list (in another tab, say): the
 * same body the server gate builds, naming the model the request carried.
 */
async function rejectAsNotEnabled(route: Route, sentModels: unknown[] = []) {
  const model: unknown = route.request().postDataJSON()?.model;
  sentModels.push(model);
  const response = modelNotEnabledResponse(
    new ModelNotEnabledError(typeof model === "string" ? model : null)
  );
  await route.fulfill({
    status: response.status,
    contentType: "application/json",
    body: await response.text(),
  });
}

test.describe("Requests for a model the user has not enabled", () => {
  test("Control should show the rejection inline, naming the saved model the composer shows", async ({
    page,
  }) => {
    await mockRecoveryChrome(page);
    const session = {
      id: "session-disabled-model",
      title: "Saved on a model that was later turned off",
      project: "acme/widgets",
      repo_id: "repo-1",
      // Not in the enabled list mockBaseChrome serves from /api/models.
      model_id: DISABLED_MODEL,
      orchestration_run_id: "run-disabled-model",
      pinned: false,
      archived: false,
      messages: [],
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
    };
    await page.route("**/api/control/sessions**", (route) => {
      const id = new URL(route.request().url()).searchParams.get("id");
      return fulfillJson(route, id ? session : [session]);
    });
    let requests = 0;
    await page.route("**/api/control/chat", async (route) => {
      requests += 1;
      // The real route gates the session's saved model, whatever the body says.
      const response = modelNotEnabledResponse(
        new ModelNotEnabledError(session.model_id)
      );
      await route.fulfill({
        status: response.status,
        contentType: "application/json",
        body: await response.text(),
      });
    });

    await page.goto(`${scopedPath("control")}?mission=${session.id}`);
    const composer = page.getByPlaceholder(
      "Ask for follow-up changes or attach images"
    );
    // The chip shows the saved model; it is never silently replaced.
    await expect(
      page.getByRole("button", { name: /gpt-5\.2/ }).first()
    ).toBeVisible();
    await composer.fill("Continue the investigation");
    await page.getByRole("button", { name: "Send" }).click();

    const alert = page.getByRole("alert").filter({ hasText: DISABLED_MODEL });
    await expect(alert).toHaveText(modelNotEnabledMessage(DISABLED_MODEL));
    expect(requests).toBe(1);
    // The draft is kept so the user can pick another model and resend.
    await expect(composer).toHaveValue("Continue the investigation");
  });

  test("web chat should show the rejection inline instead of an interrupted response", async ({
    page,
  }) => {
    await initializeTrackedEvents(page);
    await enableScopedE2EAuth(page);
    await mockActivationFlow(page);
    const sentModels: unknown[] = [];
    await page.route(/\/api\/chat(?:\?.*)?$/, (route) =>
      rejectAsNotEnabled(route, sentModels)
    );

    await page.goto(scopedPath("projects/workspace"));
    await page.getByTestId("home-sync-repos").click();
    await page.getByTestId("home-open-workspace-repo-1").click();
    const composer = page.getByRole("textbox", {
      name: "Ask the agent what to build, fix, or explain. Type / for commands or drop files here.",
    });
    await composer.fill("Explain the build script");
    await composer.press("Enter");

    await expect.poll(() => sentModels).toEqual([enabledModelId]);
    const alert = page.getByRole("alert").filter({ hasText: enabledModelId });
    await expect(alert).toHaveText(modelNotEnabledMessage(enabledModelId));
    await expect(page.getByText("Chat response interrupted")).toHaveCount(0);
  });

  test("the automation assistant should show the rejection inline", async ({
    page,
  }) => {
    await setupPatchEditor(page, "light");
    const sentModels: unknown[] = [];
    await page.route("**/api/flows/flow-1/chat", (route) =>
      rejectAsNotEnabled(route, sentModels)
    );

    await page.goto("/alex/automations/flow-1");
    await page.getByTestId("flow-assistant-toggle").click();
    const input = page.getByTestId("flow-assistant-input");
    await input.fill("Post failures to #ops");
    await input.press("Enter");

    await expect.poll(() => sentModels).toHaveLength(1);
    const [sent] = sentModels;
    await expect(page.getByTestId("flow-assistant-composer")).toContainText(
      modelNotEnabledMessage(typeof sent === "string" ? sent : null)
    );
  });
});
