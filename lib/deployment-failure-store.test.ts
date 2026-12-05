import { expect, it, vi } from "vitest";
import {
  getDeploymentFailure,
  getDeploymentFailureRevision,
  getServerDeploymentFailure,
  getServerDeploymentFailureRevision,
  setDeploymentFailure,
  subscribeDeploymentFailure,
} from "./deployment-failure-store";

it("retains failures before hydration, re-announces repeats, and supports dismissal", () => {
  setDeploymentFailure(false);
  setDeploymentFailure(true);
  expect(getDeploymentFailure()).toBe(true);
  expect(getDeploymentFailureRevision()).toBe(1);
  expect(getServerDeploymentFailure()).toBe(false);
  expect(getServerDeploymentFailureRevision()).toBe(0);
  const listener = vi.fn();
  const unsubscribe = subscribeDeploymentFailure(listener);
  // A repeat failure while the notice is showing bumps the revision so the
  // alert remounts and is announced again.
  setDeploymentFailure(true);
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
