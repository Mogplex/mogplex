import { describe, expect, it } from "vitest";
import { formatMemoryDay } from "./memories-format";

describe("formatMemoryDay", () => {
  const now = Date.parse("2026-12-05T12:00:00");

  it("should print month and day for this year", () => {
    expect(formatMemoryDay("2026-12-02T12:29:58", now)).toBe("Dec 2");
  });

  it("should add the year for an earlier year", () => {
    expect(formatMemoryDay("2025-11-20T08:00:00", now)).toBe("Nov 20, 2025");
  });

  it("should print a dash when the timestamp is missing or invalid", () => {
    expect(formatMemoryDay(null, now)).toBe("—");
    expect(formatMemoryDay("not a date", now)).toBe("—");
  });
});
