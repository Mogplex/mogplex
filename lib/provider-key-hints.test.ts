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
    expect(providerKeyHint("sk-proj-0123456789abcd")).toBe("sk-proj-…abcd");
    expect(providerKeyHint("sk-0123456789abcdefWXYZ")).toBe("sk-…WXYZ");
  });

  it("should show only the last four for an unknown format", () => {
    expect(providerKeyHint("  abcdefghijklmnop1234 ")).toBe("…1234");
    expect(providerKeyHint("gsk_SECRETSECRETSECRET9z8y")).toBe("…9z8y");
    expect(providerKeyHint("AIzaSyD-SECRETSECRETSECRET")).toBe("…CRET");
  });

  it("should never show the leading characters of an unknown format", () => {
    const hint = providerKeyHint("SECRETHEAD0123456789tail");
    expect(hint).toBe("…tail");
    expect(hint).not.toContain("SEC");
  });

  it("should cap the tail at four characters", () => {
    const hint = providerKeyHint("vck_" + "x".repeat(60) + "ABCDEFGH");
    expect(hint).toBe("vck_…EFGH");
  });

  it("should give no hint for a missing or very short key", () => {
    expect(providerKeyHint(null)).toBeNull();
    expect(providerKeyHint(undefined)).toBeNull();
    expect(providerKeyHint("")).toBeNull();
    expect(providerKeyHint("   ")).toBeNull();
    expect(providerKeyHint("abcdefghijk")).toBeNull();
    expect(providerKeyHint("sk-short")).toBeNull();
  });

  it("should give no hint when the secret after a vendor prefix is short", () => {
    expect(providerKeyHint("sk-ant-abcdefghijk")).toBeNull();
    expect(providerKeyHint("sk-ant-abcdefghijkl")).toBe("sk-ant-…ijkl");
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
