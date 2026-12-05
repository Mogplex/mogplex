import {
  cloneElement,
  Fragment,
  isValidElement,
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";

import { NavArrowDown, Search } from "iconoir-react";

import { cn } from "@/lib/utils";

/**
 * 28px search field on the wash. The label names it for assistive technology;
 * the placeholder is what shows.
 */
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  className,
  testId,
  inputProps,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  /** Test id for the input itself. */
  testId?: string;
  inputProps?: Omit<
    ComponentProps<"input">,
    "value" | "onChange" | "type" | "placeholder"
  >;
}) {
  return (
    <label className={cn("app-search", className)}>
      <Search aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? label}
        data-testid={testId}
        {...inputProps}
      />
    </label>
  );
}

/**
 * 28px native select on the wash. `label` names it for assistive technology
 * when no visible label points at it; options are the children.
 */
export function SelectField({
  label,
  className,
  children,
  ...props
}: ComponentProps<"select"> & { label?: string }) {
  return (
    <span className={cn("app-select", className)}>
      <select aria-label={label} {...props}>
        {children}
      </select>
      <NavArrowDown aria-hidden="true" />
    </span>
  );
}

/** Row of filters and actions between the page head and the content. */
export function Toolbar({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("app-toolbar", className)} {...props}>
      {children}
    </div>
  );
}

/** 36px label over a group of rows; `meta` sits at the end. */
export function SectionLabel({
  meta,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { meta?: ReactNode }) {
  return (
    <div className={cn("app-section-label", className)} {...props}>
      {children}
      {meta !== undefined ? <span className="app-meta">{meta}</span> : null}
    </div>
  );
}

export function ChipRow({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("app-chips", className)} {...props}>
      {children}
    </div>
  );
}

/**
 * 24px filter chip. A toggle (`pressed` defined) carries `aria-pressed`; a
 * plain chip is a static label.
 */
export function Chip({
  pressed,
  count,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { pressed?: boolean; count?: number }) {
  const content = (
    <>
      {children}
      {count !== undefined ? <span className="app-count">{count}</span> : null}
    </>
  );
  if (pressed === undefined && !props.onClick) {
    // Button-only attributes have no meaning on the static span.
    const {
      type: _type,
      disabled: _disabled,
      form: _form,
      formAction: _formAction,
      name: _name,
      value: _value,
      autoFocus: _autoFocus,
      ...spanProps
    } = props;
    return (
      <span
        className={cn("app-chip", className)}
        {...(spanProps as ComponentProps<"span">)}
      >
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn("app-chip", className)}
      {...props}
    >
      {content}
    </button>
  );
}

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
};

/** 28px segmented control; the selected segment lifts onto the main surface. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("app-segmented", className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="app-seg"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Label, control and help text stacked with 6px gaps. When the child is a
 * single element it gets an id (its own, `htmlFor`, or a generated one) that
 * the label points at, and the help text is wired to it with
 * `aria-describedby` (merged with any value the child already has). A
 * composite child should pass `htmlFor` and reference `helpId` itself.
 */
export function Field({
  label,
  htmlFor,
  help,
  helpId,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  help?: ReactNode;
  /** Id for the help paragraph; defaults to a generated one. */
  helpId?: string;
  className?: string;
  children?: ReactNode;
}) {
  const generatedId = useId();
  const describedBy =
    help !== undefined ? (helpId ?? `${generatedId}-help`) : undefined;
  type ControlProps = { id?: string; "aria-describedby"?: string };
  // A Fragment is not a control: ids and descriptions would be dropped.
  const single =
    isValidElement<ControlProps>(children) && children.type !== Fragment
      ? (children as ReactElement<ControlProps>)
      : null;
  const controlId =
    htmlFor ?? single?.props.id ?? (single ? `${generatedId}-control` : undefined);
  const control = single
    ? cloneElement(single, {
        id: controlId,
        "aria-describedby":
          [single.props["aria-describedby"], describedBy]
            .filter(Boolean)
            .join(" ") || undefined,
      })
    : children;
  return (
    <div className={cn("app-field", className)}>
      <label className="app-field-label" htmlFor={controlId}>
        {label}
      </label>
      {control}
      {help !== undefined ? (
        <p id={describedBy} className="app-field-help">
          {help}
        </p>
      ) : null}
    </div>
  );
}
