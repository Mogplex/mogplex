import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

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

type RowProps = {
  selected?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DataTableRow({
  href,
  selected,
  className,
  children,
  ...props
}: RowProps &
  (
    | ({ href: string } & Omit<ComponentProps<typeof Link>, "href" | "className" | "children">)
    | ({ href?: undefined } & Omit<ComponentProps<"div">, "className" | "children">)
  )) {
  const classes = cn("app-table-row", className);
  if (href !== undefined) {
    return (
      <Link
        role="row"
        href={href}
        className={classes}
        aria-selected={selected}
        {...(props as Omit<ComponentProps<typeof Link>, "href">)}
      >
        {children}
      </Link>
    );
  }
  return (
    <div
      role="row"
      className={classes}
      aria-selected={selected}
      {...(props as ComponentProps<"div">)}
    >
      {children}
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
