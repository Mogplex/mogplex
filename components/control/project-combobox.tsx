"use client";

import { useRef, useState } from "react";
import { Check, NavArrowDown } from "iconoir-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PaletteIcon } from "@/components/palette-icons";
import { RepoProjectMark } from "@/components/project-mark";
import { projectColorClass } from "@/lib/control/session-groups";
import type { Repo } from "@/lib/types";

function RepoMark({ repo }: { repo: Repo }) {
  return (
    <RepoProjectMark
      repo={repo}
      fallbackClass={projectColorClass(repo.full_name)}
    />
  );
}

export function ProjectCombobox({
  repos,
  value,
  newProjectValue,
  onValueChange,
  loading = false,
}: {
  repos: Repo[];
  value: string | null;
  loading?: boolean;
  newProjectValue: string;
  onValueChange: (value: string, projectName?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedRepo = repos.find((repo) => repo.id === value);
  const selectedLabel = loading ? "Loading projects…" : selectedRepo?.full_name ?? "New project…";
  const query = search.trim().toLowerCase();
  const matchingRepos = repos.filter((repo) =>
    `${repo.full_name} ${repo.owner ?? ""} ${repo.name ?? ""}`
      .toLowerCase()
      .includes(query)
  );
  const showNewProject = !query || !repos.some((repo) =>
    repo.full_name.toLowerCase() === query ||
    (repo.name?.trim() || repo.full_name.split("/").at(-1))?.toLowerCase() === query
  );
  // "New project…" is pinned above the scrolling repo list, so it leads the
  // keyboard order too. Enter in the search box still picks the first
  // matching repo: typing a name and pressing Enter is how people switch
  // projects, and creating stays one ArrowDown or click away.
  // Keyboard index 0 is the pinned create row when shown; repos follow it.
  const repoOptionOffset = showNewProject ? 1 : 0;
  const optionCount = repoOptionOffset + matchingRepos.length;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) setSearch("");
  };

  const selectProject = (nextValue: string) => {
    onValueChange(nextValue, nextValue === newProjectValue ? search.trim() : undefined);
    handleOpenChange(false);
  };

  const focusOption = (index: number) => optionRefs.current[index]?.focus();

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && optionCount > 0) {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "ArrowUp" && optionCount > 0) {
      // Standard listbox wrap: ArrowUp from search reaches the last repo;
      // the pinned create row is the ArrowDown target instead.
      event.preventDefault();
      focusOption(optionCount - 1);
    } else if (event.key === "Enter" && optionCount > 0) {
      event.preventDefault();
      const enterTarget =
        matchingRepos[0]?.id ?? (showNewProject ? newProjectValue : null);
      if (enterTarget) selectProject(enterTarget);
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleOpenChange(false);
    }
  };

  const handleOptionKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
    optionValue: string
  ) => {
    if (event.key === "ArrowDown" && index < optionCount - 1) {
      event.preventDefault();
      focusOption(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index === 0) searchInputRef.current?.focus();
      else focusOption(index - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectProject(optionValue);
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleOpenChange(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          disabled={loading}
          type="button"
          id="control-project"
          role="combobox"
          aria-label="Project"
          aria-expanded={open}
          aria-controls="control-project-options"
          aria-haspopup="listbox"
          data-testid="control-project-combobox"
          className="border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 focus-visible:ring-ring/50 flex h-8 w-64 max-w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-md border px-2 text-left text-xs font-medium shadow-none outline-none focus-visible:ring-2"
        >
          <span className="flex min-w-0 items-center gap-2">
            {selectedRepo && !loading ? <PaletteIcon name="repo" className="control-repo-book" /> : null}
            <span className="truncate">{selectedLabel}</span>
          </span>
          <NavArrowDown
            aria-hidden="true"
            className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="border-border bg-popover w-[var(--radix-popover-trigger-width)] min-w-64 p-0 shadow-2xl"
      >
        <div className="border-b border-border px-3">
          <input
            autoFocus
            aria-label="Search projects"
            className="placeholder:text-muted-foreground h-9 w-full bg-transparent text-xs outline-none"
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search projects..."
            ref={searchInputRef}
            value={search}
          />
        </div>
        <div
          aria-label="Project options"
          id="control-project-options"
          role="listbox"
        >
          {showNewProject ? (
            <div aria-label="Create" className="border-b border-border p-1" role="group">
              <button
                aria-selected={value === newProjectValue}
                className="hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs outline-none focus-visible:bg-accent"
                onClick={() => selectProject(newProjectValue)}
                onKeyDown={(event) =>
                  handleOptionKeyDown(event, 0, newProjectValue)
                }
                ref={(element) => {
                  optionRefs.current[0] = element;
                }}
                role="option"
                type="button"
              >
                <span className="min-w-0 flex-1 truncate">
                  {query ? `Create project "${search.trim()}"` : "New project…"}
                </span>
                {value === newProjectValue ? (
                  <Check
                    aria-label="Selected"
                    className="size-3.5 shrink-0 text-foreground"
                  />
                ) : null}
              </button>
            </div>
          ) : null}
          {/* The create row only hides on an exact repo match, so the list
              is never empty while the create row is hidden. */}
          {matchingRepos.length > 0 ? (
            <div aria-label="Repositories" className="max-h-72 overflow-y-auto overscroll-contain p-1" role="group">
              {matchingRepos.map((repo, index) => {
                const selected = repo.id === value;
                return (
                  <button
                    aria-selected={selected}
                    className="hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs outline-none focus-visible:bg-accent"
                    key={repo.id}
                    onClick={() => selectProject(repo.id)}
                    onKeyDown={(event) =>
                      handleOptionKeyDown(event, repoOptionOffset + index, repo.id)
                    }
                    ref={(element) => {
                      optionRefs.current[repoOptionOffset + index] = element;
                    }}
                    role="option"
                    type="button"
                  >
                    <RepoMark repo={repo} />
                    <span className="min-w-0 flex-1 truncate">{repo.full_name}</span>
                    {selected ? (
                      <Check
                        aria-label="Selected"
                        className="size-3.5 shrink-0 text-foreground"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
