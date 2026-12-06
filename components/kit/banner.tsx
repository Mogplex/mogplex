import type { ComponentProps, ReactNode } from "react";

import { StatusIcon } from "@/components/kit/status-icon";
import { cn } from "@/lib/utils";

/**
 * Board inline banner (`.banner`): a 40px strip on the bad tint with the fail
 * status icon, a bold lead sentence, optional detail and one xs action
 * (usually Retry). It announces itself as an alert.
 */
export function Banner({
  lead,
  action,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { lead: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className={cn("app-banner", className)} {...props}>
      <StatusIcon state="fail" />
      <span className="app-banner-text">
        <b>{lead}</b>
        {children ? <> {children}</> : null}
      </span>
      {action ? <span className="app-banner-action">{action}</span> : null}
    </div>
  );
}
