"use client";

import {
  SESSION_FILTERS,
  type SessionFilter,
} from "@/lib/control/session-presentation";

/** Narrows the queue to the sessions that need a given kind of action. */
export function SessionListFilters({
  value,
  counts,
  onChange,
}: {
  value: SessionFilter;
  counts: Record<SessionFilter, number>;
  onChange: (value: SessionFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter sessions"
      className="flex flex-wrap gap-1 px-3 pb-2"
    >
      {SESSION_FILTERS.map((filter) => {
        const active = filter.value === value;
        const count = counts[filter.value];
        return (
          <button
            key={filter.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter.value)}
            className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
              active
                ? "border-ink-600 bg-ink-750 text-ink-100"
                : "border-ink-700/60 text-ink-400 hover:border-ink-600 hover:text-ink-200"
            }`}
          >
            {filter.label}
            {filter.value === "all" ? null : (
              <span className="tabular-nums text-ink-400">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
