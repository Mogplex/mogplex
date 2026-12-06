import type { ComponentProps, ReactNode } from "react";

import { PagePhoneAction } from "@/components/kit/page-phone-action";
import { cn } from "@/lib/utils";

/**
 * Page container: 24px gutters on desktop, 16px below 1024. `narrow` centers
 * reading-width pages (settings, forms) at 928px.
 */
export function Page({
  narrow = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { narrow?: boolean }) {
  return (
    <div
      className={cn("app-page", narrow && "app-page--narrow", className)}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Title row of a screen: a plain div, not a landmark, because the shell's
 * chrome and Control's task header already own the banner role. Below 1024
 * the h1 stays in the accessibility tree but is visually hidden (the chrome
 * shows the section name) and the actions hide; keep the primary action
 * reachable elsewhere on small screens (a toolbar or a sticky footer).
 * Children render under the title row for a sub-navigation or a toolbar;
 * the head pads its own bottom when there are none.
 * `phoneAction` puts the page's primary action in the phone chrome in place of
 * the avatar (board `chrome-action`, hooks/use-shell-chrome.ts); pass the same
 * 28px primary button as in `actions`, hoisted or memoized.
 */
export function PageHead({
  title,
  description,
  actions,
  keepActions = false,
  phoneAction,
  children,
  className,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Keep the actions visible below 1024 too, for a page whose one primary action has no other home. */
  keepActions?: boolean;
  /** The primary action for the phone chrome (below 1024), e.g. `<Button size="sm"><Plus />New</Button>`. */
  phoneAction?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "app-page-head",
        !children && "app-page-head--plain",
        keepActions && "app-page-head--keep-actions",
        className
      )}
      {...props}
    >
      <div className="app-page-head-row">
        <div className="app-page-head-text">
          <h1 className="app-page-title">{title}</h1>
          {description ? <p className="app-page-sub">{description}</p> : null}
        </div>
        {actions ? <div className="app-page-actions">{actions}</div> : null}
      </div>
      {children}
      {phoneAction ? <PagePhoneAction action={phoneAction} /> : null}
    </div>
  );
}
