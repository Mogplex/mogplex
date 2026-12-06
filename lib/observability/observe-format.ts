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

const TOKEN_FORMAT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

/** Token counts to three significant digits: 612000 → "612K", 1_240_000 → "1.24M", 4100 → "4.1K". */
export function formatTokensCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return TOKEN_FORMAT.format(value);
}

/** Age without the "ago": "now", "2m", "41m", "2h", "3d". */
export function timeAgoShort(
  iso: string | null | undefined,
  now = Date.now()
): string {
  if (!iso) return "—";
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (!Number.isFinite(minutes)) return "—";
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
