/* Run status glyphs from the board's app kit: done, running, queued. */

export function StDone() {
  return (
    <svg className="lb-st lb-st-done" viewBox="0 0 14 14" aria-label="done">
      <circle cx="7" cy="7" r="5.5" />
      <path d="M4.75 7.1l1.6 1.6 3-3.2" />
    </svg>
  );
}

export function StRun() {
  return (
    <svg className="lb-st lb-st-run" viewBox="0 0 14 14" aria-label="running">
      <circle cx="7" cy="7" r="5.5" />
      <path
        d="M7 3.75a3.25 3.25 0 0 1 0 6.5z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function StQueued() {
  return (
    <svg className="lb-st lb-st-queued" viewBox="0 0 14 14" aria-label="queued">
      <circle cx="7" cy="7" r="5.5" strokeDasharray="2.2 2.1" />
    </svg>
  );
}

export function StFail() {
  return (
    <svg className="lb-st lb-st-fail" viewBox="0 0 14 14" aria-label="failed">
      <circle cx="7" cy="7" r="5.5" />
      <path d="M5 5l4 4M9 5l-4 4" />
    </svg>
  );
}
