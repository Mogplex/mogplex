export function LoadingSummary() {
  return (
    <div
      className="space-y-2"
      aria-busy="true"
      aria-label="Loading observability summary"
    >
      <div className="flex h-9 items-center gap-3">
        <div className="h-3 w-32 animate-pulse rounded bg-[var(--wash)]" />
        <div className="h-3 w-56 animate-pulse rounded bg-[var(--wash)]" />
      </div>
      <div className="app-stat-tiles lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="app-stat-tile h-[66px] animate-pulse" />
        ))}
      </div>
    </div>
  );
}
