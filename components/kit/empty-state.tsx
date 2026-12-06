import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Centered empty, zero-result or error state: a 16px icon, a one-line title,
 * at most a sentence of text, an optional mono reference line (a missing
 * path, an error digest), anything the screen adds between the text and the
 * actions (steps, a notice), and the actions that get the person unstuck.
 */
export function EmptyState({
  icon,
  title,
  titleTag: TitleTag = "p",
  text,
  reference,
  actions,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  icon?: ReactNode;
  title: ReactNode;
  /** `h2` when the state is a section of its own that assistive technology should list. */
  titleTag?: "p" | "h2";
  text?: ReactNode;
  /** Mono 12px line in `--text-4`, e.g. `missing path · /acme/runs/x`. */
  reference?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={cn("app-empty", className)} {...props}>
      {icon}
      <TitleTag className="app-empty-title">{title}</TitleTag>
      {text !== undefined ? <p className="app-empty-text">{text}</p> : null}
      {reference !== undefined ? (
        <p className="app-empty-ref">{reference}</p>
      ) : null}
      {children}
      {actions !== undefined ? (
        <div className="app-empty-actions">{actions}</div>
      ) : null}
    </div>
  );
}
