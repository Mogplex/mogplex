import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Grouping surface: 10px radius, hairline ring, no drop shadow. `flush`
 * removes the padding for panels that hold rows or a table; pair it with
 * `PanelHead` and `PanelBody`.
 */
export function Panel({
  flush = false,
  className,
  children,
  ...props
}: ComponentProps<"section"> & { flush?: boolean }) {
  return (
    <section
      className={cn("app-panel", flush && "app-panel--flush", className)}
      {...props}
    >
      {children}
    </section>
  );
}

export function PanelHead({
  meta,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { meta?: ReactNode }) {
  return (
    <div className={cn("app-panel-head", className)} {...props}>
      {children}
      {meta !== undefined ? <span className="app-meta">{meta}</span> : null}
    </div>
  );
}

export function PanelBody({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("app-panel-body", className)} {...props}>
      {children}
    </div>
  );
}
