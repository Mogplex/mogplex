"use client";

import type { ReactNode } from "react";
import type { Flask } from "iconoir-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { buttonVariants } from "@/components/ui/button";

/** Secondary pill, 32px, for the session head's menu triggers. */
export const TRIGGER_CLASS = buttonVariants({ variant: "secondary" });
export const MENU_CLASS = "w-64";
export const SEPARATOR_CLASS = "";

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
      variant={danger ? "destructive" : "default"}
    >
      <Icon aria-hidden="true" />
      {children}
    </DropdownMenuItem>
  );
}
