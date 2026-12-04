import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

type ListRowContent = {
  /** Icon, avatar or status dot at the start of the row. */
  leading?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Trailing meta: timestamps, counts, a chip, a small action. */
  meta?: ReactNode;
  /** 44px row for two-line content; the default is 36px. */
  tall?: boolean;
  className?: string;
};

type ListRowProps = ListRowContent &
  (
    | ({ href: string } & Omit<ComponentProps<typeof Link>, "href" | "className" | "children">)
    | ({ href?: undefined } & Omit<ComponentProps<"div">, "className" | "children">)
  );

/**
 * A row inside a panel or a plain list: 36px (44px `tall`), hover wash, title
 * and optional description on the left, meta on the right. Renders a link
 * when `href` is given.
 */
export function ListRow({
  leading,
  title,
  description,
  meta,
  tall = false,
  href,
  className,
  ...props
}: ListRowProps) {
  const classes = cn(
    "app-list-row",
    (tall || description !== undefined) && "app-list-row--tall",
    className
  );
  const content = (
    <>
      {leading !== undefined ? (
        <span className="app-list-row-lead">{leading}</span>
      ) : null}
      <span className="app-list-row-main">
        <span className="app-list-row-title">{title}</span>
        {description !== undefined ? (
          <span className="app-list-row-sub">{description}</span>
        ) : null}
      </span>
      {meta !== undefined ? (
        <span className="app-list-row-meta">{meta}</span>
      ) : null}
    </>
  );
  if (href !== undefined) {
    return (
      <Link
        href={href}
        className={classes}
        {...(props as Omit<ComponentProps<typeof Link>, "href">)}
      >
        {content}
      </Link>
    );
  }
  return (
    <div className={classes} {...(props as ComponentProps<"div">)}>
      {content}
    </div>
  );
}
