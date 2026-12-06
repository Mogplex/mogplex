import { describe, expect, it } from "vitest";
import { scopeInitial, scopeInitials } from "./scope-initials";

describe("scopeInitial", () => {
  it("returns the first letter, uppercased", () => {
    expect(scopeInitial("acme")).toBe("A");
    expect(scopeInitial("  dokafor")).toBe("D");
  });

  it("keeps an emoji whole and falls back for an empty label", () => {
    expect(scopeInitial("🚀 Launch")).toBe("🚀");
    expect(scopeInitial("   ")).toBe("?");
  });

  it("leaves the two-letter people initials alone", () => {
    expect(scopeInitials("Dana Okafor")).toBe("DO");
  });
});

describe("scopeInitial", () => {
  it("should return the first letter, uppercased", () => {
    expect(scopeInitial("acme")).toBe("A");
    expect(scopeInitial("  dokafor")).toBe("D");
  });

  it("should keep an emoji whole and fall back for a blank name", () => {
    expect(scopeInitial("🚀 Launch")).toBe("🚀");
    expect(scopeInitial("   ")).toBe("?");
  });
});
