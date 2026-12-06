/**
 * Run timestamps the way the run details board prints them, on a 24-hour
 * clock: "Dec 4, 02:00:03", or "Dec 4, 2026, 02:00:03" with the year, and
 * "02:00:03" for the time alone. `timeZone` defaults to the viewer's own.
 */

type StampOptions = { year?: boolean; timeZone?: string };

const CLOCK = {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
} as const;

// The viewer's own zone is the common case, so its formatters are built once.
// They resolve the zone when built, so it is pinned for the page's life; a
// change of the system zone shows after a reload.
const STAMP_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  ...CLOCK,
});
const STAMP_YEAR_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  ...CLOCK,
});
const TIME_OF_DAY_FORMAT = new Intl.DateTimeFormat("en-US", CLOCK);

function toDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Dec 4, 02:00:03", or with `year` "Dec 4, 2026, 02:00:03"; null when unset or invalid. */
export function formatRunStamp(
  value: string | null | undefined,
  { year = false, timeZone }: StampOptions = {}
) {
  const date = toDate(value);
  if (!date) return null;
  if (!timeZone) return (year ? STAMP_YEAR_FORMAT : STAMP_FORMAT).format(date);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
    ...CLOCK,
    timeZone,
  }).format(date);
}

/**
 * The time of day a timestamp fell on, "02:00:03"; null when unset or invalid.
 * Not to be confused with `formatRunClock` in node-presentation, which formats
 * a duration.
 */
export function formatRunTimeOfDay(
  value: string | null | undefined,
  { timeZone }: Pick<StampOptions, "timeZone"> = {}
) {
  const date = toDate(value);
  if (!date) return null;
  if (!timeZone) return TIME_OF_DAY_FORMAT.format(date);
  return new Intl.DateTimeFormat("en-US", { ...CLOCK, timeZone }).format(date);
}
