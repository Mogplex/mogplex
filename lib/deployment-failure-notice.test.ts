// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DeploymentFailureNotice } from "@/components/deployment-failure-notice";
import { setDeploymentFailure } from "./deployment-failure-store";

afterEach(() => {
  cleanup();
  setDeploymentFailure(false);
});

it("replaces only the message on a re-announced failure and keeps the region and Dismiss", () => {
  setDeploymentFailure(false);
  render(createElement(DeploymentFailureNotice));
  expect(screen.queryByRole("alert")).toBeNull();

  act(() => setDeploymentFailure(true));
  const region = screen.getByRole("alert");
  const message = region.querySelector("p");
  const dismiss = screen.getByRole("button", { name: "Dismiss" });
  expect(message?.textContent).toContain("Keep this tab open");
  dismiss.focus();

  // A background repeat changes nothing.
  act(() => setDeploymentFailure(true));
  expect(screen.getByRole("alert").querySelector("p")).toBe(message);

  // A deliberate retry remounts the message inside the same live region, so
  // screen readers announce it again and focus stays on Dismiss.
  act(() => setDeploymentFailure(true, { reannounce: true }));
  const next = screen.getByRole("alert").querySelector("p");
  expect(next).not.toBe(message);
  // The announced text differs per revision; identical text is skipped by
  // common screen reader and browser pairs.
  expect(next?.textContent).not.toBe(message?.textContent);
  expect(next?.textContent).toContain("Keep this tab open");
  expect(next?.textContent).toContain("Attempt 2.");
  expect(screen.getByRole("alert")).toBe(region);
  expect(screen.getByRole("button", { name: "Dismiss" })).toBe(dismiss);
  expect(document.activeElement).toBe(dismiss);

  act(() => dismiss.click());
  expect(screen.queryByRole("alert")).toBeNull();
});
