import { describe, expect, it } from "vitest";
import { APP_NAV_ITEM_DEFS } from "./app-navigation";
import { NAVIGATION_ITEMS } from "./command-palette-navigation";

describe("NAVIGATION_ITEMS", () => {
  it("should offer every app navigation destination under its sidebar label", () => {
    for (const item of APP_NAV_ITEM_DEFS) {
      expect(NAVIGATION_ITEMS).toContainEqual(
        expect.objectContaining({ path: item.path, label: item.label })
      );
    }
  });

  it("should give every row a unique search value that contains its label", () => {
    const values = NAVIGATION_ITEMS.map((item) => item.value);
    expect(new Set(values).size).toBe(values.length);
    for (const item of NAVIGATION_ITEMS) {
      expect(item.value).toContain(item.label.toLowerCase());
    }
  });

  it("should not point at the legacy workflows page", () => {
    expect(NAVIGATION_ITEMS.map((item) => item.path)).not.toContain(
      "/workflows"
    );
  });

  it("should keep Workflows searchable as Automations", () => {
    const automations = NAVIGATION_ITEMS.find(
      (item) => item.path === "/automations"
    );
    expect(automations?.value).toContain("workflows");
  });
});
