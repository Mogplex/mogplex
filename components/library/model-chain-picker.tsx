"use client";

import { useId, useState } from "react";
import { NavArrowDown, Plus } from "iconoir-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ChainCatalogModel = {
  id: string;
  name: string;
  provider: string;
  is_enabled: boolean;
  is_available: boolean;
  is_hidden?: boolean | null;
};

/**
 * 28px model picker on the wash: the chosen model's name with a chevron, or
 * a plus and the label when nothing is chosen yet. Opens a searchable list.
 */
export function ModelChainPicker({ label, model, options, disabled, onSelect, className }: {
  label: string;
  model?: { id: string; name: string };
  options: ChainCatalogModel[];
  disabled?: boolean;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const nameId = useId();
  return <Popover open={open && !disabled} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <button type="button" aria-label={label} aria-describedby={nameId} disabled={disabled}
        className={cn(
          "inline-flex h-7 max-w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-left text-sm transition-[background-color,box-shadow] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ring)] disabled:opacity-50",
          model ? "bg-[var(--wash)] text-[var(--text-1)] hover:shadow-[inset_0_0_0_1px_var(--line)]" : "text-[var(--text-3)] hover:bg-[var(--wash)] hover:text-[var(--text-1)]",
          className,
        )}>
        {!model && <Plus aria-hidden className="size-3.5 shrink-0" />}
        <span id={nameId} className="min-w-0 truncate font-medium">{model?.name ?? label}</span>
        {model && <NavArrowDown aria-hidden className="size-3 shrink-0 text-[var(--text-3)]" />}
      </button>
    </PopoverTrigger>
    <PopoverContent aria-label={`${label} options`} align="start" collisionPadding={16} className="w-[min(420px,calc(100vw-32px))] p-0">
      <Command key={open ? "open" : "closed"} label={`${label} models`}>
        <CommandInput aria-label={`Search ${label.toLowerCase()}`} placeholder="Search enabled models..." />
        <CommandList>
          <CommandEmpty>No enabled models found.</CommandEmpty>
          <CommandGroup>
            {options.map(option => <CommandItem key={option.id} value={option.id} keywords={[option.name, option.provider]}
              onSelect={() => { onSelect(option.id); setOpen(false); }}>
              {option.name}
            </CommandItem>)}
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}
