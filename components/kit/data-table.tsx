import Link from "next/link";
import type { ComponentProps, MouseEventHandler, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Responsive list table. Rows are a CSS grid on desktop (`columns` is the
 * grid-template-columns track list) and stack into cards below 1024, where
 * the head hides, `lead` cells pin top-left, `main` and `end` cells share the
 * first line and the rest wrap underneath. Mark cells `cardOnly` or
 * `deskOnly` to swap content between the two layouts.
 */
export function DataTable({
  columns,
  className,
  style,
  children,
  ...props
}: ComponentProps<"div"> & { columns: string }) {
  return (
    <div
      role="table"
      className={cn("app-table", className)}
      style={{ ...style, "--cols": columns } as React.CSSProperties}
      {...props}
    >
      {children}
    </div>
  );
}

export function DataTableHead({
  className,
  children,
  ...props
}: ComponentProps<"div">) {
  return (
    <div role="row" className={cn("app-table-head", className)} {...props}>
      {children}
    </div>
  );
}

export function DataTableHeadCell({
  className,
  align,
  children,
  ...props
}: ComponentProps<"div"> & { align?: "end" }) {
  return (
    <div
      role="columnheader"
      className={cn("app-cell", align === "end" && "app-cell--end", className)}
      {...props}
    >
      {children}
    </div>
  );
}

type RowLink = {
  /** Destination of the row. Rendered as a link stretched over the row. */
  href: string;
  /** Accessible name of that link, usually the row's main text. */
  linkLabel: string;
  /** Runs before navigation; call `preventDefault` to keep the row in place (e.g. to select it). */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

/**
 * A row stays a `role="row"` div so the table semantics hold; a row with a
 * destination adds a link stretched across it (named by `linkLabel`) so it is
 * announced as a link, and interactive cell content sits above that link.
 */
export function DataTableRow({
  link,
  selected,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { link?: RowLink; selected?: boolean }) {
  return (
    <div
      role="row"
      className={cn("app-table-row", className)}
      aria-selected={selected}
      {...props}
    >
      {children}
      {link ? (
        <Link
          href={link.href}
          aria-label={link.linkLabel}
          onClick={link.onClick}
          className="app-table-row-link"
        />
      ) : null}
    </div>
  );
}

export type DataCellVariant = "main" | "lead" | "end" | "num";

export function DataCell({
  variant,
  cardOnly = false,
  deskOnly = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  variant?: DataCellVariant;
  cardOnly?: boolean;
  deskOnly?: boolean;
}) {
  return (
    <div
      role="cell"
      className={cn(
        "app-cell",
        variant && `app-cell--${variant}`,
        cardOnly && "app-cell--card",
        deskOnly && "app-cell--desk",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
