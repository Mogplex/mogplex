import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** The only place semantic color appears on a row: an 8px dot. */
export type StatusTone = "ok" | "bad" | "warn" | "info" | "neutral" | "empty";

/**
 * 8px status dot. `label` is read by assistive technology (and findable by
 * tests) while the color carries the state visually; `pulse` marks work in
 * progress.
 */
export function StatusDot({
  tone,
  label,
  pulse = false,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  tone: StatusTone;
  label?: string;
  pulse?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center", className)} {...props}>
      <span
        aria-hidden="true"
        className="app-dot"
        data-tone={tone === "neutral" ? undefined : tone}
        data-pulse={pulse ? "true" : undefined}
      />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
