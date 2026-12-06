/**
 * Display formats for the Observe page's figures: counts with thousands
 * separators, cents-precision dollars, and compact elapsed times. The older
 * helpers in `formatters.ts` keep their precision for the call detail views.
 */

const COUNT_FORMAT = new Intl.NumberFormat("en-US");

/** 4812 → "4,812". */
export function formatCount(value: number): string {
  return COUNT_FORMAT.format(value);
}

/** 124.13 → "$124.13"; sub-cent amounts stay visible instead of reading as zero. */
export function formatDollars(cost: number | null | undefined): string {
  if (cost == null) return "—";
  if (cost === 0) return "$0.00";
  if (cost < 0.01) return "<$0.01";
  return `$${cost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** 38000 → "38s", 112000 → "1m 52s", 7_500_000 → "2h 5m"; sub-second stays in ms. */
export function formatElapsed(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m ${totalSeconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Sandbox lifetime in hours and minutes: 148_320_000 → "41h 12m". */
export function formatHoursMinutes(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
