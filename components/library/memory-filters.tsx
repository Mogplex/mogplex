"use client";

import { Xmark } from "iconoir-react";
import { SearchField, SelectField } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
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
  return (
    <SelectField
      label="Memory project"
      value={projectFilter}
      onChange={(event) => onProjectChange(event.target.value)}
      className="min-w-0 max-w-[240px]"
    >
      <option value="all">All projects</option>
      {projectOptions.map((project) => (
        <option key={project.id} value={project.id}>
          {project.label}
        </option>
      ))}
    </SelectField>
  );
}

interface SearchControlsProps {
  searchDraft: string;
  onSearchDraftChange: (value: string) => void;
  query: string;
  onSubmitSearch: () => void;
  onClearSearch: () => void;
}

export function SearchControls({
  searchDraft,
  onSearchDraftChange,
  query,
  onSubmitSearch,
  onClearSearch,
}: SearchControlsProps) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <SearchField
        label="Search memories"
        placeholder="Search memories"
        value={searchDraft}
        onChange={onSearchDraftChange}
        className="min-w-0 flex-1 max-w-[320px]"
        inputProps={{
          onKeyDown: (event) => {
            if (event.key === "Enter") onSubmitSearch();
          },
        }}
      />
      <Button type="button" variant="secondary" size="sm" onClick={onSubmitSearch}>
        Search
      </Button>
      {query && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear search"
          className="rounded-md"
          onClick={onClearSearch}
        >
          <Xmark aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
