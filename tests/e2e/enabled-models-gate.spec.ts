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
import {
  mockRecoveryChrome,
  recoverySession,
  recoveryStream,
} from "./helpers/control-recovery-fixtures";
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

  test("Control should show the rejection inline for a brand-new session's first message, and resend it once another model is picked", async ({
    page,
  }) => {
    await mockRecoveryChrome(page);
    const otherModel = "anthropic/claude-sonnet-5";
    // Registered after the chrome so it wins: two enabled models to pick from.
    await page.route("**/api/models", (route) =>
      fulfillJson(route, {
        models: [
          { id: enabledModelId, context_length: 128000 },
          { id: otherModel, context_length: 200000 },
        ],
        catalog: [
          { id: enabledModelId, context_length: 128000, is_enabled: true },
          { id: otherModel, context_length: 200000, is_enabled: true },
        ],
        default_model: enabledModelId,
      })
    );
    let stored: Record<string, unknown> | null = null;
    await page.route("**/api/control/sessions**", (route) => {
      const request = route.request();
      if (request.method() === "POST") {
        const body = request.postDataJSON() as { model_id?: string | null };
        stored = {
          ...recoverySession,
          id: "first-message-model",
          model_id: body.model_id ?? null,
          messages: [],
        };
        return fulfillJson(route, stored);
      }
      if (request.method() === "PUT" && stored) {
        stored = { ...stored, ...request.postDataJSON() };
        return fulfillJson(route, { ok: true, session: stored });
      }
      const id = new URL(request.url()).searchParams.get("id");
      return fulfillJson(route, id ? stored : stored ? [stored] : []);
    });
    // The model the new-session composer offered was turned off in another
    // tab before Start. The real route judges the session's saved model.
    let requests = 0;
    await page.route("**/api/control/chat", async (route) => {
      requests += 1;
      const saved = stored?.model_id;
      if (saved === enabledModelId) {
        const response = modelNotEnabledResponse(
          new ModelNotEnabledError(saved)
        );
        return route.fulfill({
          status: response.status,
          contentType: "application/json",
          body: await response.text(),
        });
      }
      return route.fulfill({
        status: 200,
        headers: {
          "content-type": "text/event-stream",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: recoveryStream(),
      });
    });

    await page.goto(scopedPath("control"));
    await page
      .getByPlaceholder("Ask anything or run a command...")
      .fill("Start the investigation");
    await page.getByRole("button", { name: "Start session" }).click();

    const alert = page.getByRole("alert").filter({ hasText: enabledModelId });
    await expect(alert).toContainText(modelNotEnabledMessage(enabledModelId));
    await expect(page.getByText("Your first message was not sent")).toHaveCount(
      0
    );
    expect(requests).toBe(1);

    // Recovery: pick another model, then resend the saved first message.
    await page
      .getByRole("button", {
        name: enabledModelId.split("/").pop(),
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: otherModel }).click();
    await expect.poll(() => stored?.model_id).toBe(otherModel);
    await alert.getByRole("button", { name: "Retry" }).click();

    await expect(
      page.getByText("Request recovered.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Start the investigation", { exact: true })
    ).toHaveCount(1);
    await expect(alert).toHaveCount(0);
    expect(requests).toBe(2);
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
