const MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});
const MONTH_DAY_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/**
 * The day a memory last changed, as a list prints it: "Dec 2" this year,
 * "Dec 2, 2025" before that, "—" when the timestamp is missing or invalid.
 */
export function formatMemoryDay(
  value: string | null | undefined,
  now = Date.now()
) {
  const time = value ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) return "—";
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return (sameYear ? MONTH_DAY : MONTH_DAY_YEAR).format(date);
}
