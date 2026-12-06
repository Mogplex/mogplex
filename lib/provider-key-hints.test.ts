import { describe, expect, it, vi } from "vitest";
import { providerKeyHint, withProviderKeyHints } from "./provider-key-hints";

describe("providerKeyHint", () => {
  it("should keep a known prefix and the last four characters only", () => {
    expect(providerKeyHint("vck_abcdefghijklmnop9c1e")).toBe("vck_…9c1e");
    expect(providerKeyHint("sk-ant-api03-zzzzzzzzzzzz4f2a")).toBe(
      "sk-ant-…4f2a"
    );
    expect(providerKeyHint("sk-or-v1-0123456789abcdef71b0")).toBe(
      "sk-or-v1-…71b0"
    );
    expect(providerKeyHint("sk-proj-0123456789abcd")).toBe("sk-…abcd");
  });

  it("should show only the last four for an unknown format", () => {
    expect(providerKeyHint("  abcdefghijklmnop1234 ")).toBe("…1234");
  });

  it("should give no hint for a missing or short key", () => {
    expect(providerKeyHint(null)).toBeNull();
    expect(providerKeyHint("")).toBeNull();
    expect(providerKeyHint("sk-short")).toBeNull();
  });
});

describe("withProviderKeyHints", () => {
  it("should add each row's hint and a null hint when a read fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const rows = [
      { provider: "anthropic", created_at: "a" },
      { provider: "openai", created_at: "b" },
    ];
    const result = await withProviderKeyHints(rows, async (provider) => {
      if (provider === "openai") throw new Error("vault down");
      return "sk-ant-api03-zzzzzzzzzzzz4f2a";
    });
    expect(result).toEqual([
      { provider: "anthropic", created_at: "a", hint: "sk-ant-…4f2a" },
      { provider: "openai", created_at: "b", hint: null },
    ]);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });
});
