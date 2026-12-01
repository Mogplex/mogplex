"use client";

import type { ReactNode } from "react";
import type { Flask } from "iconoir-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

export const TRIGGER_CLASS =
  "flex items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-850 px-3 py-1.5 text-[13px] font-medium text-ink-200 transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50";
export const MENU_CLASS =
  "w-64 rounded-lg border border-ink-700 bg-ink-850 py-1.5 text-[13px] shadow-2xl shadow-black/50";
export const SEPARATOR_CLASS = "my-1.5 bg-ink-700/70";

/** One row in a top bar menu; `title` explains why a disabled row is off. */
export function TopBarMenuItem({
  icon: Icon,
  danger = false,
  disabled,
  title,
  onSelect,
  children,
}: {
  icon: typeof Flask;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem
      disabled={disabled}
      title={title}
      onSelect={onSelect}
      className={`flex items-center gap-2.5 px-3 py-1.5 ${
        danger ? "text-delr" : "text-ink-200"
      }`}
    >
      <Icon
        className={`size-3.5 shrink-0 ${danger ? "" : "text-ink-400"}`}
        strokeWidth={1.8}
      />
      {children}
    </DropdownMenuItem>
  );
}
