import Link from "next/link";
import type { ComponentProps, ElementType, ReactNode } from "react";

import { scopeInitials } from "@/lib/scope-initials";
import { cn } from "@/lib/utils";

/**
 * One settings section: a heading outside the card (title, optional count,
 * chips beside it, a caption, meta or actions at the end), then whatever the
 * screen puts underneath, usually a `SettingsCard`. Without a `title` only the
 * children render; pass `titleId` pointing at a row label to name the
 * section for assistive technology.
 */
export function SettingsSection({
  title,
  titleId,
  count,
  aside,
  description,
  meta,
  actions,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  titleId?: string;
  count?: number;
  /** Chips or a badge rendered beside the heading, outside its text. */
  aside?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section
      className={cn("app-set-sec", className)}
      aria-labelledby={titleId}
      {...props}
    >
      {title !== undefined ? (
        <div className="app-set-sec-head">
          <div className="app-set-sec-text">
            <div className="app-set-sec-title-row">
              <h2 id={titleId} className="app-set-sec-title">
                {title}
              </h2>
              {count !== undefined ? (
                <span className="app-count">{count}</span>
              ) : null}
              {aside}
            </div>
            {description !== undefined ? (
              <p className="app-set-sec-sub">{description}</p>
            ) : null}
          </div>
          {meta !== undefined ? <span className="app-meta">{meta}</span> : null}
          {actions !== undefined ? (
            <div className="app-set-sec-actions">{actions}</div>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Flush card of rows; `as="ul"` when the rows are list items. */
export function SettingsCard({
  as = "div",
  className,
  children,
  ...props
}: ComponentProps<"div"> & { as?: "div" | "ul" }) {
  const Tag = as as ElementType;
  return (
    <Tag className={cn("app-set-card", className)} {...props}>
      {children}
    </Tag>
  );
}

type SettingsRowContent = {
  /** Status dot, avatar or icon at the start of the row. */
  lead?: ReactNode;
  label: ReactNode;
  labelId?: string;
  description?: ReactNode;
  /** Short trailing text before the actions. */
  meta?: ReactNode;
  /** Actions or a control at the end of the row. */
  end?: ReactNode;
  /** Align to the top for rows whose description wraps. */
  top?: boolean;
  /** Below 1024 the end slot drops to its own full-width line. */
  stack?: boolean;
  /** Keep one line below 1024 (a link row with a chevron). */
  nowrap?: boolean;
  className?: string;
};

type SettingsRowProps = SettingsRowContent &
  (
    | ({ href: string } & Omit<
        ComponentProps<typeof Link>,
        "href" | "className" | "children"
      >)
    | ({ href?: undefined; as?: "div" | "li" } & Omit<
        ComponentProps<"div">,
        "className" | "children"
      >)
  );

/**
 * A 44px row: lead, label with an optional description, meta and the end
 * slot. Renders a link when `href` is given, a list item with `as="li"`.
 */
export function SettingsRow({
  lead,
  label,
  labelId,
  description,
  meta,
  end,
  top = false,
  stack = false,
  nowrap = false,
  className,
  ...props
}: SettingsRowProps) {
  const classes = cn(
    "app-set-row",
    top && "app-set-row--top",
    stack && "app-set-row--stack",
    nowrap && "app-set-row--nowrap",
    props.href !== undefined && "app-set-row--link",
    className
  );
  const content = (
    <>
      {lead !== undefined ? (
        <span className="app-set-row-lead">{lead}</span>
      ) : null}
      <span className="app-set-row-main">
        <span id={labelId} className="app-set-row-label">
          {label}
        </span>
        {description !== undefined ? (
          <span className="app-set-row-desc">{description}</span>
        ) : null}
      </span>
      {meta !== undefined ? (
        <span className="app-set-row-meta">{meta}</span>
      ) : null}
      {end !== undefined ? <span className="app-set-row-end">{end}</span> : null}
    </>
  );
  if (props.href !== undefined) {
    const { href, ...linkProps } = props;
    return (
      <Link href={href} className={classes} {...linkProps}>
        {content}
      </Link>
    );
  }
  const { as = "div", href: _href, ...rest } = props;
  const Tag = as as ElementType;
  return (
    <Tag className={classes} {...rest}>
      {content}
    </Tag>
  );
}

/** Definition list inside a card: `SettingsDlItem` children. */
export function SettingsDl({ className, children, ...props }: ComponentProps<"dl">) {
  return (
    <dl className={cn("app-set-dl", className)} {...props}>
      {children}
    </dl>
  );
}

export function SettingsDlItem({
  term,
  className,
  children,
}: {
  term: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <dt>{term}</dt>
      <dd className={className}>{children}</dd>
    </>
  );
}

/** Inline form row: fields grow, controls and buttons hug the end. */
export function SettingsForm({
  attach = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  /** The form belongs to the row above it (no line, indented). */
  attach?: boolean;
}) {
  return (
    <div
      className={cn("app-set-form", attach && "app-set-form--attach", className)}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Neutral notice (or a failure with `tone="bad"`): a dot, the text and
 * optional actions. Pass `role` when it should be announced.
 */
export function SettingsNote({
  tone = "neutral",
  lead,
  actions,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  tone?: "neutral" | "bad";
  lead?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      className={cn("app-set-note", tone === "bad" && "app-set-note--bad", className)}
      {...props}
    >
      {lead !== undefined ? (
        <span className="app-set-row-lead">{lead}</span>
      ) : null}
      <span className="app-set-note-text">{children}</span>
      {actions !== undefined ? (
        <span className="app-set-note-actions">{actions}</span>
      ) : null}
    </div>
  );
}

/** 28px avatar (20px `sm`, 40px `lg`): an image, an icon or initials. */
export function SettingsAvatar({
  name,
  src,
  icon,
  round = false,
  size = "md",
  className,
}: {
  name: string;
  src?: string | null;
  icon?: ReactNode;
  round?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "app-set-av",
        round && "app-set-av--round",
        size !== "md" && `app-set-av--${size}`,
        className
      )}
    >
      {src ? <img src={src} alt="" /> : (icon ?? scopeInitials(name))}
    </span>
  );
}

/** 36px group label between rows, an `h3` so the group is a landmark. */
export function SettingsGroupLabel({
  meta,
  className,
  children,
  ...props
}: ComponentProps<"h3"> & { meta?: ReactNode }) {
  return (
    <h3 className={cn("app-set-group", className)} {...props}>
      {children}
      {meta !== undefined ? <span className="app-meta">{meta}</span> : null}
    </h3>
  );
}

/** One-line secret on the main surface, ellipsized. */
export function SettingsSecret({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  return (
    <span className={cn("app-set-secret", className)}>
      <code className="select-all">{value}</code>
    </span>
  );
}
