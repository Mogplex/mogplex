import assert from "node:assert/strict";
import test from "node:test";
import type { ControlStatusContext } from "../../hooks/use-control-status";
import { installControlHookDom } from "../support/control-hook-dom";

test("Control status publishers set the bar's state and clear it on unmount", async () => {
  const restoreDom = installControlHookDom();
  try {
    const [{ renderHook, act }, status] = await Promise.all([
      import("@testing-library/react"),
      import("../../hooks/use-control-status"),
    ]);
    const { useControlStatusStore } = status;
    const read = () => useControlStatusStore.getState();

    const initialContext: ControlStatusContext = {
      repoFullName: "acme/widgets",
      branch: "work/one",
      sandboxId: "sandbox-one",
    };
    const context = renderHook(
      (props: ControlStatusContext) => status.usePublishControlContext(props),
      { initialProps: initialContext }
    );
    const activity = renderHook(
      ({ running }: { running: number }) =>
        status.usePublishControlActivity(running),
      { initialProps: { running: 2 } }
    );
    act(() => status.publishControlRealtime("connected"));
    assert.deepEqual(read(), {
      repoFullName: "acme/widgets",
      branch: "work/one",
      sandboxId: "sandbox-one",
      runningSessions: 2,
      realtime: "connected",
    });

    context.rerender({
      repoFullName: "acme/widgets",
      branch: "work/two",
      sandboxId: null,
    });
    activity.rerender({ running: 0 });
    assert.equal(read().branch, "work/two");
    assert.equal(read().sandboxId, null);
    assert.equal(read().runningSessions, 0);

    context.unmount();
    assert.equal(read().repoFullName, null);
    assert.equal(read().branch, null);
    assert.equal(
      read().runningSessions,
      0,
      "activity outlives the context publisher"
    );

    activity.unmount();
    assert.equal(read().runningSessions, null);
    assert.equal(read().realtime, null);
  } finally {
    restoreDom();
  }
});
