import { describe, expect, it } from "vitest";

import {
  formatCount,
  formatDollars,
  formatElapsed,
  formatHoursMinutes,
  formatTokensCompact,
  timeAgoShort,
} from "./observe-format";

describe("observe figures", () => {
  it("should group thousands when formatting counts", () => {
    expect(formatCount(4812)).toBe("4,812");
    expect(formatCount(12)).toBe("12");
  });

  it("should show dollars to the cent and keep sub-cent amounts visible", () => {
    expect(formatDollars(124.13)).toBe("$124.13");
    expect(formatDollars(15.02)).toBe("$15.02");
    expect(formatDollars(1234.5)).toBe("$1,234.50");
    expect(formatDollars(0.004)).toBe("<$0.01");
    expect(formatDollars(0)).toBe("$0.00");
    expect(formatDollars(null)).toBe("—");
  });

  it("should print elapsed time as whole seconds, then minutes and seconds", () => {
    expect(formatElapsed(38_000)).toBe("38s");
    expect(formatElapsed(112_000)).toBe("1m 52s");
    expect(formatElapsed(192_000)).toBe("3m 12s");
    expect(formatElapsed(7_500_000)).toBe("2h 5m");
    expect(formatElapsed(420)).toBe("420ms");
    expect(formatElapsed(null)).toBe("—");
  });

  it("should keep sandbox time in hours past a day", () => {
    expect(formatHoursMinutes(41 * 3_600_000 + 12 * 60_000)).toBe("41h 12m");
    expect(formatHoursMinutes(25 * 60_000)).toBe("25m");
    expect(formatHoursMinutes(0)).toBe("0m");
  });
});

describe("observe compact figures", () => {
  it("should print token counts to three significant digits", () => {
    expect(formatTokensCompact(612_000)).toBe("612K");
    expect(formatTokensCompact(1_240_000)).toBe("1.24M");
    expect(formatTokensCompact(4_100)).toBe("4.1K");
    expect(formatTokensCompact(18_400)).toBe("18.4K");
    expect(formatTokensCompact(950)).toBe("950");
    expect(formatTokensCompact(null)).toBe("—");
  });

  it("should print an age without the trailing ago", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(timeAgoShort("2026-12-05T11:59:40Z", now)).toBe("now");
    expect(timeAgoShort("2026-12-05T11:58:00Z", now)).toBe("2m");
    expect(timeAgoShort("2026-12-05T10:00:00Z", now)).toBe("2h");
    expect(timeAgoShort("2026-12-02T12:00:00Z", now)).toBe("3d");
    expect(timeAgoShort(undefined, now)).toBe("—");
  });
});
