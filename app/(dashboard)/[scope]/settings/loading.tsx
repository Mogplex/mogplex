import { Page } from "@/components/kit/page-head";
import { SettingsCard } from "@/components/kit/settings";
import { Skeleton } from "@/components/ui/skeleton";

function LoadingSection({ rows }: { rows: number }) {
  return (
    <div className="app-set-sec">
      <div className="app-set-sec-head">
        <div className="app-set-sec-text">
          <Skeleton className="w-28" />
          <Skeleton className="mt-1.5 w-64 max-w-full" />
        </div>
      </div>
      <SettingsCard>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="app-set-row">
            <span className="app-set-row-main gap-1.5">
              <Skeleton className="w-36" />
              <Skeleton className="w-56 max-w-full" />
            </span>
            <Skeleton className="w-14 flex-none" />
          </div>
        ))}
      </SettingsCard>
    </div>
  );
}

/**
 * Mirrors the settings template (page head, then sections of 44px rows) in
 * kit skeleton bars. It stays separate from the scope loading state so the
 * settings sidebar holds while a settings page loads.
 */
export default function Loading() {
  return (
    <Page narrow className="app-set-page" role="status" aria-label="Loading settings">
      <span className="sr-only">Loading settings</span>
      <div className="app-page-head app-page-head--plain">
        <div className="app-page-head-row">
          <div className="app-page-head-text">
            <div className="app-skel-head">
              <Skeleton className="app-skel-title" />
              <Skeleton className="app-skel-sub" />
            </div>
          </div>
        </div>
      </div>
      <LoadingSection rows={1} />
      <LoadingSection rows={3} />
      <LoadingSection rows={2} />
    </Page>
  );
}
