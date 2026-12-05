import { Page } from "@/components/kit/page-head";
import { SettingsCard } from "@/components/kit/settings";
import { Skeleton } from "@/components/ui/skeleton";

function LoadingSection({ rows }: { rows: number }) {
  return (
    <div className="app-set-sec">
      <div className="app-set-sec-head">
        <div className="app-set-sec-text">
          <Skeleton className="h-4 w-28 rounded" />
          <Skeleton className="mt-1 h-3 w-64 rounded" />
        </div>
      </div>
      <SettingsCard>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="app-set-row">
            <span className="app-set-row-main gap-1.5">
              <Skeleton className="h-3.5 w-36 rounded" />
              <Skeleton className="h-3 w-56 rounded" />
            </span>
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
        ))}
      </SettingsCard>
    </div>
  );
}

/** Mirrors the settings template: page head, then sections of 44px rows. */
export default function Loading() {
  return (
    <Page narrow className="app-set-page" role="status" aria-label="Loading settings">
      <div className="app-page-head app-page-head--plain">
        <div className="app-page-head-row">
          <div className="app-page-head-text">
            <Skeleton className="h-5 w-32 rounded" />
            <Skeleton className="mt-1 h-3.5 w-80 rounded" />
          </div>
        </div>
      </div>
      <LoadingSection rows={1} />
      <LoadingSection rows={3} />
      <LoadingSection rows={2} />
    </Page>
  );
}
