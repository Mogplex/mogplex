import { afterEach, describe, expect, it, vi } from "vitest";
import { createDescribeTeamKeys } from "./team-provider-key-list";

const key = (provider: "anthropic" | "openai", updatedAt: string) => ({
  provider,
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: updatedAt,
});

const readKey = async () => "sk-ant-api03-synthetic-key-4f2a";

describe("createDescribeTeamKeys", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should name the saver of the key's latest save", async () => {
    const describeTeamKeys = createDescribeTeamKeys({
      listKeys: async () => [key("anthropic", "2026-11-30T10:00:00.000Z")],
      readKey,
      listUpdaters: async () => [
        {
          provider: "anthropic",
          updatedAt: "2026-11-30T10:00:00.250Z",
          updatedBy: "Marcus Chen",
        },
      ],
    });
    expect(await describeTeamKeys("team-1")).toEqual([
      expect.objectContaining({
        hint: "sk-ant-…4f2a",
        updated_at: "2026-11-30T10:00:00.000Z",
        updated_by: "Marcus Chen",
      }),
    ]);
  });

  it("should not credit an earlier save's author when the latest save has no event", async () => {
    const describeTeamKeys = createDescribeTeamKeys({
      listKeys: async () => [key("anthropic", "2026-11-30T10:00:00.000Z")],
      readKey,
      listUpdaters: async () => [
        {
          provider: "anthropic",
          updatedAt: "2026-11-02T09:00:00.000Z",
          updatedBy: "Dana Okafor",
        },
      ],
    });
    const [row] = await describeTeamKeys("team-1");
    expect(row.updated_at).toBe("2026-11-30T10:00:00.000Z");
    expect(row.updated_by).toBeNull();
  });

  it("should still list keys with no saver when the updater lookup fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const describeTeamKeys = createDescribeTeamKeys({
      listKeys: async () => [
        key("anthropic", "2026-11-30T10:00:00.000Z"),
        key("openai", "2026-11-29T10:00:00.000Z"),
      ],
      readKey,
      listUpdaters: async () => {
        throw new Error("database unavailable");
      },
    });
    const rows = await describeTeamKeys("team-1");
    expect(rows.map((row) => [row.provider, row.updated_by])).toEqual([
      ["anthropic", null],
      ["openai", null],
    ]);
    expect(rows.every((row) => row.hint === "sk-ant-…4f2a")).toBe(true);
    expect(errors).toHaveBeenCalledOnce();
  });
});
