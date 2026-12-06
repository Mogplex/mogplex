import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activityCounts, lastRunWords } from "./run-words";

describe("activityCounts", () => {
  it("should list only the non-zero counters in reading order", () => {
    expect(
      activityCounts({
        failed_24h: 2,
        running_count: 0,
        pending_count: 1,
        deferred_24h: 3,
      })
    ).toEqual(["2 failed / 24h", "1 pending", "3 deferred / 24h"]);
  });

  it("should return nothing when every counter is empty", () => {
    expect(activityCounts({ failed_24h: null })).toEqual([]);
  });
});

describe("lastRunWords", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("should read a finished run as its age and outcome, success as ok", () => {
    expect(lastRunWords("success", "2026-12-06T11:56:00Z")).toBe("4m ago · ok");
    expect(lastRunWords("failed", "2026-12-06T09:00:00Z")).toBe(
      "3h ago · failed"
    );
  });

  it("should show the status alone when the run has not started", () => {
    expect(lastRunWords("running", null)).toBe("running");
  });

  it("should say never run when there is no run", () => {
    expect(lastRunWords(null, null)).toBe("never run");
  });
});
