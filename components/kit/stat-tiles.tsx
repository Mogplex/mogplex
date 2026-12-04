import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Four tiles across on desktop, two below 1024. */
export function StatTiles({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("app-stat-tiles", className)} {...props}>
      {children}
    </div>
  );
}

/**
 * One figure with its label and an optional second line (delta, period,
 * unit). Numbers are tabular; semantic color belongs on the meta text only.
 */
export function StatTile({
  label,
  value,
  meta,
  className,
  ...props
}: ComponentProps<"div"> & {
  label: ReactNode;
  value: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className={cn("app-stat-tile", className)} {...props}>
      <div className="app-stat-label">{label}</div>
      <div className="app-stat-value">{value}</div>
      {meta !== undefined ? <div className="app-stat-meta">{meta}</div> : null}
    </div>
  );
}
