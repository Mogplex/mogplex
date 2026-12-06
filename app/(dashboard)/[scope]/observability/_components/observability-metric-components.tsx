import { StatTile } from "@/components/kit/stat-tiles";

/**
 * A neutral stat tile. The label is plain text; `info` explains the figure
 * on hover and stays readable to assistive technology without a pointer.
 */
export function MetricCell({
  label,
  value,
  detail,
  info,
}: {
  label: string;
  value: string;
  detail: string;
  info: string;
}) {
  return (
    <StatTile
      label={label}
      title={info}
      value={value}
      meta={
        <>
          <span className="block truncate">{detail}</span>
          <span className="sr-only">{info}</span>
        </>
      }
    />
  );
}

/** A stat tile that drills into the table behind the number. */
export function SignalButton({
  label,
  value,
  detail,
  ariaLabel,
  onClick,
}: {
  label: string;
  value: string;
  detail: string;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className="app-stat-tile text-left transition-[background-color] duration-150 hover:bg-[var(--wash)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      onClick={onClick}
    >
      <div className="app-stat-label">{label}</div>
      <div className="app-stat-value">{value}</div>
      <div className="app-stat-meta truncate">{detail}</div>
    </button>
  );
}
