import { describe, expect, it } from "vitest";
import { DERIVED_TITLE_MAX, deriveSessionTitle } from "./session-title";

const REQUEST = `Repository: Mogplex/mogplex (the open-source Mogplex platform — Next.js 16, React 19)

Task: Turn the Control session list into a work queue with per-row state.
Keep rows compact.`;

describe("deriveSessionTitle", () => {
  it("should keep an operator-chosen title verbatim", () => {
    expect(
      deriveSessionTitle({ title: "Sidebar polish", request: REQUEST })
    ).toBe("Sidebar polish");
  });

  it("should summarize the request when the stored title was cut from it", () => {
    const stored = REQUEST.slice(0, 80);
    expect(deriveSessionTitle({ title: stored, request: REQUEST })).toBe(
      "Turn the Control session list into a work queue with…"
    );
  });

  it("should strip a repository preamble written on the same line as the task", () => {
    const request =
      "Repo: acme/widgets (storefront). Fix the checkout total rounding";
    expect(deriveSessionTitle({ title: request, request })).toBe(
      "Fix the checkout total rounding"
    );
  });

  it("should replace placeholder titles with the request's first sentence", () => {
    expect(
      deriveSessionTitle({
        title: "New session",
        request: "Add a dark mode toggle. Then update the docs.",
      })
    ).toBe("Add a dark mode toggle.");
  });

  it("should fall back to the stored title when only a cut-off preamble is known", () => {
    const stored =
      "Repository: Mogplex/mogplex (the open-source Mogplex platform — Next.js 16…";
    const title = deriveSessionTitle({ title: stored });
    expect(title.length).toBeLessThanOrEqual(DERIVED_TITLE_MAX);
    expect(title.startsWith("Repository: Mogplex/mogplex")).toBe(true);
  });

  it("should derive from a stored preamble title when the request is unknown", () => {
    expect(
      deriveSessionTitle({
        title: "Repository: acme/widgets\nTask: Fix flaky login test",
      })
    ).toBe("Fix flaky login test");
  });

  it("should clip long requests at a word boundary within the limit", () => {
    const request = `Investigate ${"very ".repeat(30)}slow builds`;
    const title = deriveSessionTitle({ title: "", request });
    expect(title.length).toBeLessThanOrEqual(DERIVED_TITLE_MAX);
    expect(title.endsWith("very…")).toBe(true);
  });

  it("should strip markdown list and heading markers", () => {
    expect(
      deriveSessionTitle({ title: "", request: "## Goal: ship the queue view" })
    ).toBe("ship the queue view");
  });

  it("should keep a short operator title even when the request starts with it", () => {
    expect(
      deriveSessionTitle({
        title: "Fix",
        request: "Fix the checkout total rounding in the cart summary",
      })
    ).toBe("Fix");
    expect(
      deriveSessionTitle({
        title: "Fix the checkout total",
        request: "Fix the checkout total rounding in the cart summary",
      })
    ).toBe("Fix the checkout total");
  });

  it("should name an empty session", () => {
    expect(deriveSessionTitle({ title: "  ", request: null })).toBe(
      "New session"
    );
  });
});
