"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, NavArrowDown } from "iconoir-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useMemberships } from "@/hooks/use-memberships";
import { useUser } from "@/hooks/use-user";
import { switchScopePath } from "@/lib/scope-switch";
import { ScopeIcon } from "@/components/scope-icon";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

function ActiveMark({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <span className="ml-auto flex items-center">
      <Check aria-hidden="true" className="size-4" />
      <span className="sr-only">Current project</span>
    </span>
  );
}

/** The active scope: the personal slug wins over a team that shares it. */
function useActiveScope() {
  const { scope } = useParams<{ scope?: string }>();
  const { user } = useUser();
  const { memberships, isLoading } = useMemberships();
  const personalLabel = useMemo(
    () => memberships.personal.name || user?.github_username || "Personal",
    [memberships.personal.name, user?.github_username]
  );
  const personalActive = Boolean(
    scope && memberships.personal.slug === scope
  );
  const activeTeam = personalActive
    ? undefined
    : memberships.teams.find((team) => team.slug === scope);
  return { scope, memberships, isLoading, personalLabel, personalActive, activeTeam };
}

function ScopeCommandList({
  inputRef,
  onSelected,
}: {
  inputRef?: React.Ref<HTMLInputElement>;
  onSelected: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { scope, memberships, isLoading, personalLabel, personalActive } =
    useActiveScope();
  const [search, setSearch] = useState("");

  const handleSelect = (nextScope: string) => {
    const target = switchScopePath(pathname || "/", scope, nextScope);
    setSearch("");
    onSelected();
    router.push(target);
  };

  const handleCreateTeam = () => {
    setSearch("");
    onSelected();
    router.push("/new/team");
  };

  return (
    <Command>
      <CommandInput
        ref={inputRef}
        aria-label="Search projects"
        placeholder="Search projects..."
        value={search}
        onValueChange={setSearch}
      />
      <CommandList className="max-h-64">
        <CommandEmpty>No projects found.</CommandEmpty>
        <CommandGroup heading="Personal">
          {memberships.personal.slug ? (
            <CommandItem
              aria-current={personalActive ? "true" : undefined}
              value={`personal ${personalLabel} ${memberships.personal.slug}`}
              onSelect={() => handleSelect(memberships.personal.slug!)}
            >
              <ScopeIcon name={personalLabel} className="h-5 w-5 text-[10px]" />
              <span className="flex-1 truncate">{personalLabel}</span>
              <ActiveMark active={personalActive} />
            </CommandItem>
          ) : (
            <div className="text-muted-foreground px-2 py-1.5 text-xs">
              {isLoading ? "Loading…" : "No personal project set"}
            </div>
          )}
        </CommandGroup>

        {memberships.teams.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Teams">
              {memberships.teams.map((team) => {
                const isActive = !personalActive && scope === team.slug;
                return (
                  <CommandItem
                    key={team.id}
                    aria-current={isActive ? "true" : undefined}
                    value={`team ${team.name} ${team.slug}`}
                    onSelect={() => handleSelect(team.slug)}
                  >
                    <ScopeIcon
                      name={team.name}
                      iconUrl={team.iconUrl}
                      className="h-5 w-5 text-[10px]"
                    />
                    <span className="flex-1 truncate">{team.name}</span>
                    <ActiveMark active={isActive} />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup>
          <CommandItem value="create new team" onSelect={handleCreateTeam}>
            + Create team
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/** "Switch project" submenu inside the user menu. */
export function ScopeMenuItems({
  onScopeSelected,
}: {
  onScopeSelected?: () => void;
}) {
  const { personalLabel, personalActive, activeTeam } = useActiveScope();
  const [open, setOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const activeLabel = personalActive
    ? personalLabel
    : (activeTeam?.name ?? "Select project");

  useEffect(() => {
    if (!open) return;

    const frameId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frameId);
  }, [open]);

  return (
    <DropdownMenuSub open={open} onOpenChange={setOpen}>
      <DropdownMenuSubTrigger className="gap-2">
        <span>Switch project</span>
        <span className="text-muted-foreground ml-auto max-w-24 truncate text-xs">
          {activeLabel}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-72 p-0">
        <ScopeCommandList
          inputRef={searchInputRef}
          onSelected={() => {
            setOpen(false);
            onScopeSelected?.();
          }}
        />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The scope switcher in the app chrome: avatar, name, chevron. */
export function ScopeButton({
  onScopeSelected,
  testIdPrefix = "top-bar",
}: {
  onScopeSelected?: () => void;
  /** Distinguishes a second instance (the phone nav sheet) from the chrome. */
  testIdPrefix?: string;
}) {
  const { scope, personalLabel, activeTeam } = useActiveScope();
  const [open, setOpen] = useState(false);
  if (!scope) return null;
  const label = activeTeam?.name ?? personalLabel;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="app-scope focus-visible:outline-ring outline-none focus-visible:outline-1"
          aria-label={`Switch project, ${label}${activeTeam ? " team" : ""}`}
          data-testid={`${testIdPrefix}-${activeTeam ? "active-team" : "personal-scope"}`}
        >
          <ScopeIcon
            name={label}
            iconUrl={activeTeam?.iconUrl}
            className="app-scope-avatar"
          />
          <span className="max-w-40 truncate">{label}</span>
          <NavArrowDown aria-hidden="true" strokeWidth={2} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-72 p-0">
        <ScopeCommandList
          onSelected={() => {
            setOpen(false);
            onScopeSelected?.();
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
