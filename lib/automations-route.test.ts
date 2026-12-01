import { describe, expect, it } from "vitest";
import {
  buildAutomationsHref,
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
});
