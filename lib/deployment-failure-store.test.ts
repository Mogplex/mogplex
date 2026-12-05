import { expect, it, vi } from "vitest";
import {
  getDeploymentFailure,
  getDeploymentFailureRevision,
  getServerDeploymentFailure,
  getServerDeploymentFailureRevision,
  setDeploymentFailure,
  subscribeDeploymentFailure,
} from "./deployment-failure-store";

it("retains failures before hydration, coalesces background repeats, re-announces deliberate ones, and supports dismissal", () => {
  setDeploymentFailure(false);
  setDeploymentFailure(true);
  expect(getDeploymentFailure()).toBe(true);
  expect(getDeploymentFailureRevision()).toBe(1);
  expect(getServerDeploymentFailure()).toBe(false);
  expect(getServerDeploymentFailureRevision()).toBe(0);
  const listener = vi.fn();
  const unsubscribe = subscribeDeploymentFailure(listener);
  // Background reads failing while the notice shows do not re-announce it.
  setDeploymentFailure(true);
  expect(listener).not.toHaveBeenCalled();
  expect(getDeploymentFailureRevision()).toBe(1);
  // A deliberate retry (a failed save) bumps the revision so the message
  // remounts and screen readers announce it again.
  setDeploymentFailure(true, { reannounce: true });
  expect(listener).toHaveBeenCalledTimes(1);
  expect(getDeploymentFailureRevision()).toBe(2);
  setDeploymentFailure(false);
  expect(listener).toHaveBeenCalledTimes(2);
  expect(getDeploymentFailure()).toBe(false);
  expect(getDeploymentFailureRevision()).toBe(0);
  // Dismissing an already hidden notice is a no-op.
  setDeploymentFailure(false);
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
  setDeploymentFailure(true);
  expect(listener).toHaveBeenCalledTimes(2);
  setDeploymentFailure(false);
});
