import { DataTable } from "@/components/kit/data-table";
import { Page } from "@/components/kit/page-head";
import { SkeletonTableRow } from "@/components/kit/skeleton-row";
import { StatTiles } from "@/components/kit/stat-tiles";
import { Skeleton } from "@/components/ui/skeleton";

function TileSkeleton({ width, className }: { width: string; className?: string }) {
  return (
    <span className={`app-stat-tile ${className ?? ""}`}>
      <Skeleton style={{ width }} />
      <Skeleton className="app-skel-value" />
    </span>
  );
}

/**
 * Board loading state: a 160x15 title bar and a 256px line, three stat tiles
 * (two on a phone), then table rows (three on desktop, two cards on a phone).
 */
export default function Loading() {
  return (
    <Page role="status" aria-label="Please wait">
      <span className="sr-only">Please wait</span>
      {/* The placeholder head, tiles and table are drawing, not content. */}
      <div aria-hidden="true">
        <div className="app-page-head app-page-head--plain">
          <div className="app-skel-head">
            <Skeleton className="app-skel-title" />
            <Skeleton className="app-skel-sub" />
          </div>
        </div>
        <StatTiles className="app-skel-tiles">
          <TileSkeleton width="56%" />
          <TileSkeleton width="40%" />
          <TileSkeleton width="64%" className="max-lg:hidden" />
        </StatTiles>
        <DataTable columns="14px minmax(0, 1fr) 96px 64px" className="mt-1.5">
          <SkeletonTableRow />
          <SkeletonTableRow main="48%" meta="96px" end="44px" />
          <SkeletonTableRow main="70%" end="52px" className="max-lg:hidden" />
        </DataTable>
      </div>
    </Page>
  );
}
