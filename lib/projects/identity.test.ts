import { describe, expect, it } from "vitest";
import {
  PROJECT_ACCENT_COLORS,
  accentColorCss,
  normalizeRepoIdentityPatch,
} from "./identity";

describe("normalizeRepoIdentityPatch", () => {
  it("should leave identity untouched when the body names neither field", () => {
    expect(normalizeRepoIdentityPatch({ runtime: "node26" })).toEqual({
      ok: true,
      updates: {},
    });
  });

  it("should accept every palette colour and a lowercased hex value", () => {
    for (const color of PROJECT_ACCENT_COLORS) {
      expect(normalizeRepoIdentityPatch({ accent_color: color })).toEqual({
        ok: true,
        updates: { accent_color: color },
      });
    }
    expect(normalizeRepoIdentityPatch({ accent_color: " #A1B2C3 " })).toEqual({
      ok: true,
      updates: { accent_color: "#a1b2c3" },
    });
  });

  it("should clear both fields when they are null or blank", () => {
    expect(
      normalizeRepoIdentityPatch({ accent_color: null, icon_url: "  " })
    ).toEqual({ ok: true, updates: { accent_color: null, icon_url: null } });
  });

  it("should reject a colour outside the palette and hex form", () => {
    expect(normalizeRepoIdentityPatch({ accent_color: "red; x" })).toEqual({
      ok: false,
      error: "Choose a colour from the palette.",
    });
  });

  it("should accept an https icon URL and reject other schemes", () => {
    expect(
      normalizeRepoIdentityPatch({ icon_url: "https://acme.dev/icon.svg" })
    ).toEqual({
      ok: true,
      updates: { icon_url: "https://acme.dev/icon.svg", icon_cleared: false },
    });
    for (const icon of [
      // eslint-disable-next-line sonarjs/no-clear-text-protocols -- rejection-path fixture
      "http://acme.dev/icon.png",
      // eslint-disable-next-line no-script-url -- rejection-path fixture
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "not a url",
    ]) {
      expect(normalizeRepoIdentityPatch({ icon_url: icon })).toEqual({
        ok: false,
        error: "Icon URL must start with https://.",
      });
    }
  });
});

describe("normalizeRepoIdentityPatch icon_cleared", () => {
  it("should store an explicit clear as a boolean", () => {
    expect(
      normalizeRepoIdentityPatch({ icon_url: null, icon_cleared: true })
    ).toEqual({ ok: true, updates: { icon_url: null, icon_cleared: true } });
  });

  it("should lift the clear when an icon URL is saved", () => {
    expect(
      normalizeRepoIdentityPatch({
        icon_url: "https://acme.dev/icon.svg",
        icon_cleared: true,
      })
    ).toEqual({
      ok: true,
      updates: { icon_url: "https://acme.dev/icon.svg", icon_cleared: false },
    });
  });

  it("should ignore an un-clear that carries no icon, so a stale client cannot undo a clear", () => {
    for (const icon_cleared of [false, "yes", null]) {
      expect(
        normalizeRepoIdentityPatch({ icon_url: null, icon_cleared })
      ).toEqual({ ok: true, updates: { icon_url: null } });
    }
  });
});

describe("accentColorCss", () => {
  it("should map palette colours to theme tokens and pass hex through", () => {
    expect(accentColorCss("teal")).toBe("var(--project-teal)");
    expect(accentColorCss("#a1b2c3")).toBe("#a1b2c3");
    expect(accentColorCss(null)).toBeNull();
    expect(accentColorCss("bogus")).toBeNull();
  });
});
