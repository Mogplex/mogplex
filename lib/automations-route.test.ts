import { describe, expect, it } from "vitest";
import {
  buildAutomationEditorHref,
  buildAutomationRunHref,
  buildAutomationsHref,
  readAutomationRunId,
  isAutomationEditorPath,
  parseAutomationsView,
} from "./automations-route";

describe("automations route", () => {
  it("should default to the flows view when view is missing or unknown", () => {
    expect(parseAutomationsView(undefined)).toBe("flows");
    expect(parseAutomationsView(null)).toBe("flows");
    expect(parseAutomationsView("schedules")).toBe("flows");
  });

  it("should read the triggers and assignments views", () => {
    expect(parseAutomationsView("triggers")).toBe("triggers");
    expect(parseAutomationsView(["assignments", "flows"])).toBe("assignments");
  });

  it("should target the scoped automations page without a view for flows", () => {
    expect(buildAutomationsHref("alex")).toBe("/alex/automations");
  });

  it("should preserve legacy query parameters including repeated keys", () => {
    expect(
      buildAutomationsHref("alex", {
        tab: "runs",
        flow: "flow-1",
        filter: ["failed", "running"],
        omitted: undefined,
      })
    ).toBe(
      "/alex/automations?tab=runs&flow=flow-1&filter=failed&filter=running"
    );
  });

  it("should set the view for triggers and assignments over any incoming view", () => {
    expect(buildAutomationsHref("acme", { id: "t1" }, "triggers")).toBe(
      "/acme/automations?id=t1&view=triggers"
    );
    expect(buildAutomationsHref("acme", { view: "flows" }, "assignments")).toBe(
      "/acme/automations?view=assignments"
    );
  });

  it("should keep other parameters when switching sections in both directions", () => {
    const onTriggers = buildAutomationsHref(
      "alex",
      new URLSearchParams("flow=flow-1&installation=42"),
      "triggers"
    );
    expect(onTriggers).toBe(
      "/alex/automations?flow=flow-1&installation=42&view=triggers"
    );
    const back = buildAutomationsHref(
      "alex",
      new URLSearchParams(onTriggers.split("?")[1]),
      "flows"
    );
    expect(back).toBe("/alex/automations?flow=flow-1&installation=42");
  });

  it("should build the editor URL for one automation, optionally on its runs", () => {
    expect(buildAutomationEditorHref("alex", "flow-1")).toBe(
      "/alex/automations/flow-1"
    );
    expect(buildAutomationEditorHref("acme", "a b", { tab: "runs" })).toBe(
      "/acme/automations/a%20b?tab=runs"
    );
  });

  it("should recognise pages inside one automation, not the list", () => {
    expect(isAutomationEditorPath("/alex/automations/flow-1", "alex")).toBe(
      true
    );
    expect(isAutomationEditorPath("/alex/automations", "alex")).toBe(false);
    expect(isAutomationEditorPath("/alex/automations/", "alex")).toBe(false);
    expect(
      isAutomationEditorPath("/alex/automations/flow-1/runs/r1", "alex")
    ).toBe(true);
    expect(isAutomationEditorPath("/acme/automations/flow-1", "alex")).toBe(
      false
    );
  });

  it("should build the run replay URL and read the run back from it", () => {
    const href = buildAutomationRunHref("alex", "flow 1", "job/2");
    expect(href).toBe("/alex/automations/flow%201/runs/job%2F2");
    expect(readAutomationRunId(href)).toBe("job/2");
    expect(readAutomationRunId("/alex/automations/flow-1")).toBeNull();
    expect(readAutomationRunId("/alex/automations/flow-1/runs/")).toBeNull();
    expect(isAutomationEditorPath(href, "alex")).toBe(true);
  });
});
