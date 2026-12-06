"use client";

import { useId, useState, type ReactNode } from "react";
import useSWR from "swr";
import { Book, Page, Plus } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";

type NamedItem = { id: string; name: string; description?: string | null };

const listFetcher = async (url: string): Promise<NamedItem[]> => {
  const res = await fetch(url);
  return res.ok ? ((await res.json()) as NamedItem[]) : [];
};

function toggle(ids: string[], id: string, on: boolean) {
  if (on) return ids.includes(id) ? ids : [...ids, id];
  return ids.filter((entry) => entry !== id);
}

const CHIP_CLASS =
  "max-w-full gap-1.5 aria-pressed:bg-[var(--wash)] aria-pressed:text-[var(--text-1)] [&>svg]:size-3.5 [&>svg]:shrink-0";

/**
 * The attached items as pressed chips (press again to detach), then one
 * "Add" chip that opens a searchable list of the library items not yet
 * attached.
 */
function ChipPicker({
  label,
  addLabel,
  help,
  icon,
  items,
  selected,
  onChange,
  emptyText,
}: {
  label: string;
  addLabel: string;
  help: string;
  icon: ReactNode;
  items: NamedItem[];
  selected: string[];
  onChange: (next: string[]) => void;
  emptyText: string;
}) {
  const [open, setOpen] = useState(false);
  const helpId = useId();
  const chosen = new Set(selected);
  const attached: NamedItem[] = [];
  const available: NamedItem[] = [];
  for (const item of items) (chosen.has(item.id) ? attached : available).push(item);
  const noun = label.toLowerCase();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0" aria-describedby={helpId}>
      <legend className="mb-1.5 p-0 text-sm font-medium text-[var(--text-1)]">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {attached.map((item) => (
          <Chip
            key={item.id}
            pressed
            title={item.description ?? undefined}
            className={CHIP_CLASS}
            onClick={() => onChange(toggle(selected, item.id, false))}
          >
            {icon}
            <span className="truncate">{item.name}</span>
          </Chip>
        ))}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Chip className={CHIP_CLASS} aria-haspopup="listbox">
              <Plus aria-hidden="true" />
              {addLabel}
            </Chip>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-0">
            <Command label={`Search ${noun}`}>
              <CommandInput placeholder={`Search ${noun}…`} />
              <CommandList className="max-h-60">
                <CommandEmpty>
                  {items.length === 0 ? emptyText : available.length === 0 ? `Every ${noun.replace(/s$/, "")} is attached.` : "No matches."}
                </CommandEmpty>
                {available.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={`${item.name} ${item.description ?? ""} ${item.id}`}
                    onSelect={() => {
                      onChange(toggle(selected, item.id, true));
                      setOpen(false);
                    }}
                  >
                    {icon}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item.name}</span>
                      {item.description ? <span className="block truncate text-xs text-[var(--text-3)]">{item.description}</span> : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      <p id={helpId} className="m-0 text-xs text-[var(--text-3)]">{help}</p>
    </fieldset>
  );
}

/**
 * Skills, rules, and team sharing for an agent. Skills and rules come from
 * the editor's own library; the resolver loads them by id at run time.
 */
export function AgentAttachmentsFields({
  skillIds,
  setSkillIds,
  ruleIds,
  setRuleIds,
  shared,
  setShared,
  canShare,
  canEditSharing,
}: {
  skillIds: string[];
  setSkillIds: (ids: string[]) => void;
  ruleIds: string[];
  setRuleIds: (ids: string[]) => void;
  shared: boolean;
  setShared: (shared: boolean) => void;
  canShare: boolean;
  canEditSharing: boolean;
}) {
  const { data: skills = [] } = useSWR<NamedItem[]>("/api/skills", listFetcher);
  const { data: rules = [] } = useSWR<NamedItem[]>(
    "/api/rules?table=agent_rules",
    listFetcher
  );
  const shareHelpId = useId();

  return (
    <>
      <ChipPicker
        label="Skills"
        addLabel="Add skill"
        help="Skill files the agent reads on demand in the sandbox."
        icon={<Book aria-hidden="true" />}
        items={skills}
        selected={skillIds}
        onChange={setSkillIds}
        emptyText="No skills in your library yet."
      />
      <ChipPicker
        label="Rules"
        addLabel="Add rule"
        help="Instructions inlined into every run."
        icon={<Page aria-hidden="true" />}
        items={rules}
        selected={ruleIds}
        onChange={setRuleIds}
        emptyText="No rules in your library yet."
      />
      {canShare && (
        <div className="flex items-center gap-3 border-t border-[var(--line)] pt-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <label htmlFor={`${shareHelpId}-switch`} className="text-sm font-medium text-[var(--text-1)]">
              Share with team
            </label>
            <span id={shareHelpId} className="text-xs text-[var(--text-3)]">
              {canEditSharing
                ? "Teammates can run and edit this agent. Only you can change sharing or delete it."
                : "Only the owner can change where this agent is shared."}
            </span>
          </span>
          <Switch
            id={`${shareHelpId}-switch`}
            checked={shared}
            disabled={!canEditSharing}
            aria-describedby={shareHelpId}
            onCheckedChange={setShared}
          />
        </div>
      )}
    </>
  );
}
