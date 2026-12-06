"use client";

import { NavIcon } from "@/components/nav-icons";
import { PaletteIcon } from "@/components/palette-icons";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import type { ControlSessionSummary } from "@/lib/control/session-types";

export function SessionCommands({ sessions, error, isLoading, retry, onSelect }: {
  sessions: ControlSessionSummary[];
  error: unknown;
  isLoading: boolean;
  retry: () => void;
  onSelect: (id: string) => void;
}) {
  if (!sessions.length && !error && !isLoading) return null;
  return (
    <CommandGroup heading="Sessions">
      {isLoading && <p role="status" className="px-2 py-1.5 text-xs text-muted-foreground">Please wait…</p>}
      {error ? <CommandItem value="retry-control-sessions" onSelect={retry}>
          <PaletteIcon name="refresh" className="text-muted-foreground" />
          <span className="flex-1 truncate">Could not load sessions. Try again.</span>
        </CommandItem> : null}
      {sessions.map((session) => (
        <CommandItem key={session.id} value={`session-${session.id}`} onSelect={() => onSelect(session.id)}>
          <NavIcon id="control" className="text-muted-foreground" />
          <span className="flex-1 truncate">{session.title}</span>
          {session.project ? (
            <span className="text-muted-foreground max-w-[45%] shrink-0 truncate text-xs">{session.project}</span>
          ) : null}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}
