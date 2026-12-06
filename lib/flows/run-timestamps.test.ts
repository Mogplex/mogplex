import { describe, expect, it } from "vitest";
import { formatRunTimeOfDay, formatRunStamp } from "./run-timestamps";

const UTC = { timeZone: "UTC" };

describe("formatRunStamp", () => {
  it("should print month, day and a 24-hour clock", () => {
    expect(formatRunStamp("2026-12-04T02:00:03Z", UTC)).toBe("Dec 4, 02:00:03");
    expect(formatRunStamp("2026-12-01T15:09:00Z", UTC)).toBe("Dec 1, 15:09:00");
  });

  it("should add the year when asked", () => {
    expect(formatRunStamp("2026-12-04T02:00:03Z", { ...UTC, year: true })).toBe(
      "Dec 4, 2026, 02:00:03"
    );
  });

  it("should print midnight as 00, not 24", () => {
    expect(formatRunStamp("2026-12-04T00:00:00Z", UTC)).toBe("Dec 4, 00:00:00");
  });

  it("should return null when the value is missing or invalid", () => {
    expect(formatRunStamp(null)).toBeNull();
    expect(formatRunStamp(undefined)).toBeNull();
    expect(formatRunStamp("not a date")).toBeNull();
  });
});

describe("formatRunTimeOfDay", () => {
  it("should print the time alone on a 24-hour clock", () => {
    expect(formatRunTimeOfDay("2026-12-01T15:09:48Z", UTC)).toBe("15:09:48");
  });

  it("should return null when the value is missing or invalid", () => {
    expect(formatRunTimeOfDay(null)).toBeNull();
    expect(formatRunTimeOfDay("nope")).toBeNull();
  });
});
