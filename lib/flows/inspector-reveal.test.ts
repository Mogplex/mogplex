import { describe, expect, it } from "vitest";
import {
  inspectorRevealReason,
  resolveInspectorCollapsed,
} from "./inspector-reveal";

describe("inspectorRevealReason", () => {
  it("should name the version diff when a version is compared", () => {
    expect(
      inspectorRevealReason({ overlayKind: "version", replaying: false })
    ).toBe("version-diff");
  });

  it("should name the patch when an assistant patch is pending", () => {
    expect(
      inspectorRevealReason({ overlayKind: "patch", replaying: false })
    ).toBe("patch");
  });

  it("should name the replay when a run is replayed, whatever else is set", () => {
    expect(inspectorRevealReason({ overlayKind: null, replaying: true })).toBe(
      "replay"
    );
    expect(
      inspectorRevealReason({ overlayKind: "version", replaying: true })
    ).toBe("replay");
  });

  it("should name nothing when the editor shows only the draft", () => {
    expect(
      inspectorRevealReason({ overlayKind: null, replaying: false })
    ).toBeNull();
  });
});

describe("resolveInspectorCollapsed", () => {
  it("should follow the saved preference when nothing needs the inspector", () => {
    expect(
      resolveInspectorCollapsed({
        preference: true,
        reason: null,
        override: null,
      })
    ).toBe(true);
    expect(
      resolveInspectorCollapsed({
        preference: false,
        reason: null,
        override: null,
      })
    ).toBe(false);
  });

  it("should expand a collapsed inspector while a diff, patch or replay needs it", () => {
    for (const reason of ["version-diff", "patch", "replay"] as const) {
      expect(
        resolveInspectorCollapsed({ preference: true, reason, override: null })
      ).toBe(false);
    }
  });

  it("should keep a collapse made during the same stretch", () => {
    expect(
      resolveInspectorCollapsed({
        preference: false,
        reason: "replay",
        override: { reason: "replay", collapsed: true },
      })
    ).toBe(true);
  });

  it("should ignore a collapse made for another reason", () => {
    expect(
      resolveInspectorCollapsed({
        preference: true,
        reason: "version-diff",
        override: { reason: "replay", collapsed: true },
      })
    ).toBe(false);
  });

  it("should go back to the saved preference once the reason ends", () => {
    expect(
      resolveInspectorCollapsed({
        preference: true,
        reason: null,
        override: { reason: "version-diff", collapsed: false },
      })
    ).toBe(true);
  });
});
