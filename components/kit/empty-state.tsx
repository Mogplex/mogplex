import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Centered empty, zero-result or error state: a 16px icon, a one-line title,
 * at most a sentence of text and the actions that get the person unstuck.
 */
export function EmptyState({
  icon,
  title,
  text,
  actions,
  className,
  ...props
}: ComponentProps<"div"> & {
  icon?: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={cn("app-empty", className)} {...props}>
      {icon}
      <p className="app-empty-title">{title}</p>
      {text !== undefined ? <p className="app-empty-text">{text}</p> : null}
      {actions !== undefined ? (
        <div className="app-empty-actions">{actions}</div>
      ) : null}
    </div>
  );
}
