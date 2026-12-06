import { describe, expect, it } from "vitest";
import { formatConnectionTestedAgo } from "./status";

const now = new Date("2026-12-05T14:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe("formatConnectionTestedAgo", () => {
  it("should say Not tested when there is no test", () => {
    expect(formatConnectionTestedAgo(null, now)).toBe("Not tested");
  });

  it("should count minutes and hours within a day", () => {
    expect(formatConnectionTestedAgo(ago(20_000), now)).toBe("Tested just now");
    expect(formatConnectionTestedAgo(ago(5 * 60_000), now)).toBe(
      "Tested 5m ago"
    );
    expect(formatConnectionTestedAgo(ago(2 * 3_600_000), now)).toBe(
      "Tested 2h ago"
    );
  });

  it("should switch buckets exactly at their edges", () => {
    const cases: [number, string][] = [
      [59_000, "Tested just now"],
      [60_000, "Tested 1m ago"],
      [59 * 60_000, "Tested 59m ago"],
      [60 * 60_000, "Tested 1h ago"],
      [23 * 3_600_000, "Tested 23h ago"],
      [24 * 3_600_000, "Tested yesterday"],
      [47 * 3_600_000, "Tested yesterday"],
      [48 * 3_600_000, "Tested 2d ago"],
      [6 * 86_400_000, "Tested 6d ago"],
      [7 * 86_400_000, "Tested Nov 28"],
    ];
    for (const [elapsed, label] of cases) {
      expect(formatConnectionTestedAgo(ago(elapsed), now)).toBe(label);
    }
  });

  it("should read a test time ahead of the clock as just now", () => {
    expect(formatConnectionTestedAgo(ago(-5 * 60_000), now)).toBe(
      "Tested just now"
    );
  });

  it("should say yesterday, then days, then the date", () => {
    expect(formatConnectionTestedAgo(ago(30 * 3_600_000), now)).toBe(
      "Tested yesterday"
    );
    expect(formatConnectionTestedAgo(ago(3 * 86_400_000), now)).toBe(
      "Tested 3d ago"
    );
    expect(formatConnectionTestedAgo("2026-11-02T12:00:00Z", now)).toBe(
      "Tested Nov 2"
    );
  });
});
