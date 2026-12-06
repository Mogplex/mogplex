import type { ComponentProps } from "react";

import { DataCell } from "@/components/kit/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A list row while it loads: the status ring, a main bar and an end bar. */
export function SkeletonListRow({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("app-skel-row", className)} {...props}>
      <Skeleton dot />
      <Skeleton className="app-skel--main" />
      <Skeleton />
    </div>
  );
}

/**
 * A `DataTable` row while it loads (board loading state): the ring in the
 * lead cell, a main bar at `main` of the row's width, a card-only meta bar
 * for the phone card, an end bar and a desktop-only trailing bar.
 */
export function SkeletonTableRow({
  main = "62%",
  meta = "120px",
  end = "56px",
  className,
  ...props
}: ComponentProps<"div"> & { main?: string; meta?: string; end?: string }) {
  return (
    <div role="row" aria-busy="true" className={cn("app-table-row", className)} {...props}>
      <DataCell variant="lead">
        <Skeleton dot />
      </DataCell>
      <DataCell variant="main">
        <Skeleton style={{ width: main }} />
      </DataCell>
      <DataCell cardOnly>
        <Skeleton style={{ width: meta }} />
      </DataCell>
      <DataCell variant="end">
        <Skeleton style={{ width: end }} />
      </DataCell>
      <DataCell deskOnly>
        <Skeleton style={{ width: "48px" }} />
      </DataCell>
    </div>
  );
}
