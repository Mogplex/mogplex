"use client";

import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { EmptyState } from "@/components/kit/empty-state";
import { ProviderIcon } from "@/components/provider-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ACCOUNT_FALLBACK_MODEL_MAX_COUNT } from "@/lib/models/fallback-limits";
import { cn } from "@/lib/utils";
import type { ModelChain } from "@/components/library/model-chain";
import { providerLabel } from "@/lib/models/provider-label";
import { CatalogRoutingCell, chainRole } from "./catalog-routing-cell";
import {
  formatContextLength,
  formatPerMillion,
  type CatalogRow,
  type SortDirection,
  type SortKey,
} from "@/lib/models/model-catalog-view";

/** icon, model, provider, context, input, output, routing, enabled */
const COLUMNS = "20px minmax(0, 1fr) 88px 56px 76px 84px 128px 40px";

function SortHeader({
  label,
  sortKey,
  activeSortKey,
  direction,
  onSort,
  align,
}: {
  label: string;
  sortKey: SortKey;
  activeSortKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
  align?: "end";
}) {
  const active = sortKey === activeSortKey;
  return (
    <DataTableHeadCell
      align={align}
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm transition-colors hover:text-[var(--text-1)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]",
          active && "text-[var(--text-2)]"
        )}
      >
        {label}
        <span aria-hidden className="text-[var(--text-4)]">
          {active ? (direction === "asc" ? "↑" : "↓") : ""}
        </span>
      </button>
    </DataTableHeadCell>
  );
}

const SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"];

type Props = {
  loadState: "loading" | "loaded" | "failed";
  rows: CatalogRow[];
  chain: ModelChain;
  /** The saved chain: roles that differ from it carry the draft icon. */
  savedChain?: ModelChain;
  chainDisabled: boolean;
  chainSaving: boolean;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSort: (key: SortKey) => void;
  onChainChange: (chain: ModelChain) => void;
  onToggle: (id: string, enabled: boolean) => void;
};

/**
 * The catalog as a 44px kit table: provider icon, name with the model id,
 * provider, context, prices per million, the routing role or the actions
 * that give the row one, and the enabled switch. Below 1024 rows are
 * two-line cards: name and switch, then `Provider · context · in / out`
 * with the routing chip or menu at its end.
 */
export function ModelCatalogTable({
  loadState,
  rows,
  chain,
  savedChain,
  chainDisabled,
  chainSaving,
  sortKey,
  sortDirection,
  onSort,
  onChainChange,
  onToggle,
}: Props) {
  const fallbacksFull = chain.fallbacks.length >= ACCOUNT_FALLBACK_MODEL_MAX_COUNT;
  const sort = { activeSortKey: sortKey, direction: sortDirection, onSort };
  return (
    <DataTable columns={COLUMNS} data-testid="models-table">
      <DataTableHead>
        <DataTableHeadCell />
        <SortHeader label="Model" sortKey="name" {...sort} />
        <SortHeader label="Provider" sortKey="provider" {...sort} />
        <SortHeader label="Context" sortKey="context_length" align="end" {...sort} />
        <SortHeader label="Input / 1M" sortKey="pricing_input" align="end" {...sort} />
        <SortHeader label="Output / 1M" sortKey="pricing_output" align="end" {...sort} />
        <SortHeader label="Routing" sortKey="state" {...sort} />
        <SortHeader label="Enabled" sortKey="is_enabled" align="end" {...sort} />
      </DataTableHead>
      {loadState === "loading" ? (
        <div role="status" aria-label="Loading models" className="flex flex-col">
          {SKELETON_ROWS.map((key) => (
            <DataTableRow key={key} aria-hidden="true">
              <DataCell variant="lead"><Skeleton className="size-5 rounded-full" /></DataCell>
              <DataCell variant="main"><Skeleton className="h-3.5 w-36" /></DataCell>
              <DataCell><Skeleton className="h-3 w-16" /></DataCell>
              <DataCell variant="num"><Skeleton className="h-3 w-10" /></DataCell>
              <DataCell variant="num"><Skeleton className="h-3 w-12" /></DataCell>
              <DataCell variant="num"><Skeleton className="h-3 w-12" /></DataCell>
              <DataCell />
              <DataCell variant="end"><Skeleton className="h-4 w-7 rounded-full" /></DataCell>
            </DataTableRow>
          ))}
        </div>
      ) : rows.length === 0 ? (
        loadState === "failed" ? (
          <EmptyState
            role="alert"
            title="Could not load the model catalog."
            text="Reload the page to try again."
          />
        ) : (
          <EmptyState title="No models match the current filters." />
        )
      ) : (
        rows.map((model) => {
          const role = chainRole(chain, model.id);
          const provider = providerLabel(model.provider);
          const context = formatContextLength(model.context_length);
          const input = formatPerMillion(model.pricing_input);
          const output = formatPerMillion(model.pricing_output);
          return (
            <DataTableRow
              key={model.id}
              data-testid="models-row"
              data-in-chain={role ? "true" : "false"}
              className={cn(!model.is_available && "text-[var(--text-3)]")}
            >
              <DataCell variant="lead">
                <ProviderIcon provider={model.provider} testId={`models-provider-icon-${model.id}`} className="size-5" />
              </DataCell>
              <DataCell variant="main">
                <span data-testid="models-row-name">{model.name}</span>
                <span className="hidden font-mono text-xs font-normal text-[var(--text-4)] lg:inline">{model.id}</span>
              </DataCell>
              <DataCell cardOnly data-testid="models-row-summary">
                {`${provider} · ${context} · ${input} / ${output}`}
              </DataCell>
              <DataCell deskOnly>{provider}</DataCell>
              <DataCell deskOnly variant="num">{context}</DataCell>
              <DataCell deskOnly variant="num" data-testid="models-row-pricing">{input}</DataCell>
              <DataCell deskOnly variant="num">{output}</DataCell>
              <DataCell className={cn("overflow-visible", !role && "max-lg:ml-auto")}>
                <CatalogRoutingCell
                  model={model}
                  chain={chain}
                  saved={savedChain}
                  disabled={chainDisabled}
                  fallbacksFull={fallbacksFull}
                  onChainChange={onChainChange}
                />
              </DataCell>
              <DataCell variant="end" className="overflow-visible">
                <Switch
                  checked={model.is_enabled}
                  aria-label={`${model.name} enabled`}
                  data-testid={`models-toggle-${model.id}`}
                  disabled={chainSaving}
                  onCheckedChange={(enabled) => onToggle(model.id, enabled)}
                />
              </DataCell>
            </DataTableRow>
          );
        })
      )}
    </DataTable>
  );
}
