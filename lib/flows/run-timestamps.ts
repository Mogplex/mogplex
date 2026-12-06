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
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(year ? { year: "numeric" } : {}),
    ...CLOCK,
    timeZone,
  }).format(date);
}

/** "02:00:03"; null when unset or invalid. */
export function formatRunClock(
  value: string | null | undefined,
  { timeZone }: Pick<StampOptions, "timeZone"> = {}
) {
  const date = toDate(value);
  if (!date) return null;
  return new Intl.DateTimeFormat("en-US", { ...CLOCK, timeZone }).format(date);
}
