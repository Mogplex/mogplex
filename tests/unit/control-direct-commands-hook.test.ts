import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { useDirectCommands } from "../../components/control/use-direct-commands";
import { useOperatorCommandsStore } from "../../components/control/use-operator-commands";
import type { SandboxRecord } from "../../lib/types";

const SESSION = "session-1";
// The hook reads only the sandbox id and its runtime status.
const sandbox = {
  id: "sandbox-1",
  runtime_summary: { status: "running" },
} as unknown as SandboxRecord;

async function runWith(response: () => Response) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  const values = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => response(),
  };
  for (const [key, value] of Object.entries(values))
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  useOperatorCommandsStore.setState({ sessions: {} });
  const { renderHook, act, waitFor } = await import("@testing-library/react");
  const view = renderHook(() =>
    useDirectCommands({
      sessionId: SESSION,
      sandbox,
      openCommands: () => {},
    })
  );
  try {
    await act(async () => view.result.current.runCustom("printenv"));
    await waitFor(() =>
      assert.notEqual(
        useOperatorCommandsStore.getState().sessions[SESSION]?.[0]?.state,
        "running"
      )
    );
    return useOperatorCommandsStore.getState().sessions[SESSION]?.[0];
  } finally {
    view.unmount();
  }
}

test("a command the server refuses before it starts shows as failed, not unconfirmed", async () => {
  const entry = await runWith(() =>
    Response.json(
      {
        error: "Reading credentials is blocked.",
        code: "credential_access_blocked",
      },
      { status: 422 }
    )
  );
  assert.equal(entry?.state, "failed");
  assert.equal(entry?.exitCode, null);
  assert.match(entry?.output ?? "", /Reading credentials is blocked\./);
});

test("a started command whose stream ends without an exit code shows as unconfirmed", async () => {
  const entry = await runWith(
    () =>
      new Response(
        `data: ${JSON.stringify({ type: "log", stream: "stdout", data: "partial" })}\n\n`,
        { headers: { "content-type": "text/event-stream" } }
      )
  );
  assert.equal(entry?.state, "unconfirmed");
  assert.match(entry?.output ?? "", /^partial\n/);
});
