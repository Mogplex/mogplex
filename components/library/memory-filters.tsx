"use client";

import { Book } from "iconoir-react";
import { SearchField, SelectField } from "@/components/kit/controls";
import type { MemoryResourceScope } from "./context-section-types";
import { SCOPE_LABELS } from "./context-section-types";

interface ProjectOption {
  id: string;
  label: string;
}

interface ScopeControlsProps {
  resourceScope: MemoryResourceScope;
  onScopeChange: (scope: MemoryResourceScope) => void;
  activeTeamId: string | null;
}

export function ScopeControls({
  resourceScope,
  onScopeChange,
  activeTeamId,
}: ScopeControlsProps) {
  return (
    <div role="group" aria-label="Memory scope" className="app-segmented">
      {(Object.keys(SCOPE_LABELS) as MemoryResourceScope[]).map((scope) => {
        const disabled = scope === "team" && !activeTeamId;
        return (
          <button
            key={scope}
            type="button"
            disabled={disabled}
            title={
              disabled
                ? "Switch to a team scope to see memories shared with that team."
                : undefined
            }
            aria-pressed={resourceScope === scope}
            onClick={() => onScopeChange(scope)}
            className="app-seg disabled:pointer-events-none disabled:opacity-40"
          >
            {SCOPE_LABELS[scope]}
          </button>
        );
      })}
    </div>
  );
}

interface ProjectSelectProps {
  projectFilter: string;
  onProjectChange: (value: string) => void;
  projectOptions: ProjectOption[];
}

export function ProjectSelect({
  projectFilter,
  onProjectChange,
  projectOptions,
}: ProjectSelectProps) {
  // The repo glyph sits over the select's leading padding, as the board draws it.
  return (
    <span className="relative inline-flex min-w-0 max-w-[240px] items-center max-lg:max-w-none max-lg:flex-1">
      <Book aria-hidden="true" className="pointer-events-none absolute left-[9px] z-[1] size-3.5 text-[var(--text-3)]" />
      <SelectField
        label="Memory project"
        value={projectFilter}
        onChange={(event) => onProjectChange(event.target.value)}
        className="w-full min-w-0 [&>select]:w-full [&>select]:pl-[29px]"
      >
        <option value="all">All projects</option>
        {projectOptions.map((project) => (
          <option key={project.id} value={project.id}>
            {project.label}
          </option>
        ))}
      </SelectField>
    </span>
  );
}

interface SearchControlsProps {
  searchDraft: string;
  onSearchDraftChange: (value: string) => void;
  onSubmitSearch: () => void;
}

/**
 * The memory search: Enter runs it, and emptying the field shows the whole
 * lane again. It grows to 360px on desktop and takes its own row on a phone.
 */
export function SearchControls({
  searchDraft,
  onSearchDraftChange,
  onSubmitSearch,
}: SearchControlsProps) {
  return (
    <SearchField
      label="Search memories"
      placeholder="Search memories"
      value={searchDraft}
      onChange={onSearchDraftChange}
      className="min-w-0 flex-1 max-w-[360px] max-lg:max-w-none max-lg:basis-full"
      inputProps={{
        enterKeyHint: "search",
        onKeyDown: (event) => {
          if (event.key === "Enter") onSubmitSearch();
        },
      }}
    />
  );
}
