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
    <div role="group" aria-label="Filter sessions" className="app-chips">
      {SESSION_FILTERS.map((filter) => {
        const active = filter.value === value;
        const count = counts[filter.value];
        return (
          <button
            key={filter.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter.value)}
            className="app-chip"
          >
            {filter.label}
            {filter.value === "all" ? null : (
              <span className="app-count">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
