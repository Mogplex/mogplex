"use client";

import { CheckCircle, InfoCircle, WarningCircle } from "iconoir-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { PasswordVisibilityToggle } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";

type AuthFieldProps = {
  id: string;
  label: string;
  /** Text shown before the value inside the field, such as a URL prefix. */
  prefix?: ReactNode;
  /** A help line under the field. */
  help?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>;

/** 13px label over a 40px field; password fields get the show/hide button. */
export function AuthField({
  id,
  label,
  prefix,
  help,
  type,
  disabled,
  className,
  ...input
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const revealed = visible && !disabled;
  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-label">
        {label}
      </label>
      <div
        className="auth-input-wrap"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setVisible(false);
        }}
      >
        {prefix ? <span className="auth-input-prefix">{prefix}</span> : null}
        <input
          id={id}
          {...input}
          type={isPassword && revealed ? "text" : type}
          disabled={disabled}
          className={cn("auth-input", className)}
        />
        {isPassword ? (
          <PasswordVisibilityToggle
            visible={revealed}
            onToggle={() => setVisible((current) => !current)}
            label={label.toLowerCase()}
            disabled={disabled}
            aria-controls={id}
            data-testid={`${id}-toggle`}
            className="auth-input-action"
          />
        ) : null}
      </div>
      {help}
    </div>
  );
}

export function AuthHelp({
  tone,
  children,
}: {
  tone?: "ok" | "bad";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "auth-help",
        tone === "ok" && "auth-help--ok",
        tone === "bad" && "auth-help--bad"
      )}
    >
      {tone === "ok" ? (
        <CheckCircle aria-hidden width={16} height={16} />
      ) : tone === "bad" ? (
        <WarningCircle aria-hidden width={16} height={16} />
      ) : null}
      {children}
    </span>
  );
}

/**
 * The inline notice: 13px on the wash with a leading icon. `bad` is the
 * only coloured variant and colours the icon, not the text.
 */
export function AuthNote({
  tone,
  icon,
  role,
  testId,
  className,
  children,
}: {
  tone?: "bad" | "ok";
  icon?: ReactNode;
  role?: string;
  testId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      data-testid={testId}
      className={cn(
        "auth-note",
        tone === "bad" && "auth-note--bad",
        tone === "ok" && "auth-note--ok",
        className
      )}
    >
      {icon ??
        (tone === "bad" ? (
          <WarningCircle aria-hidden width={16} height={16} />
        ) : tone === "ok" ? (
          <CheckCircle aria-hidden width={16} height={16} />
        ) : (
          <InfoCircle aria-hidden width={16} height={16} />
        ))}
      <span>{children}</span>
    </div>
  );
}

export function AuthFormError({
  message,
  testId,
}: {
  message: string | null;
  testId: string;
}) {
  if (!message) return null;
  return (
    <AuthNote tone="bad" role="alert" testId={testId}>
      {message}
    </AuthNote>
  );
}

export function AuthFormNotice({
  children,
  testId,
}: {
  children: ReactNode;
  testId: string;
}) {
  return (
    <AuthNote tone="ok" testId={testId}>
      {children}
    </AuthNote>
  );
}

export function AuthDivider() {
  return (
    <div aria-hidden className="auth-divider">
      or
    </div>
  );
}
