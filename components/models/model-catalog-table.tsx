"use client";

import { Chip } from "@/components/kit/controls";
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { EmptyState } from "@/components/kit/empty-state";
import { ProviderIcon } from "@/components/provider-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ACCOUNT_FALLBACK_MODEL_MAX_COUNT } from "@/lib/models/fallback-limits";
import { cn } from "@/lib/utils";
import {
  addFallback,
  setChainPrimary,
  type ModelChain,
} from "@/components/library/model-chain";
import {
  formatContextLength,
  formatPerMillion,
  type CatalogRow,
  type SortDirection,
  type SortKey,
} from "@/lib/models/model-catalog-view";

/** icon, model, provider, context, input, output, routing, enabled */
const COLUMNS = "24px minmax(0, 1fr) 104px 64px 84px 84px 200px 40px";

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

function chainRole(chain: ModelChain, id: string) {
  if (chain.primary === id) return "Primary";
  const index = chain.fallbacks.indexOf(id);
  return index === -1 ? null : `Fallback ${index + 1}`;
}

const SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"];

type Props = {
  loadState: "loading" | "loaded" | "failed";
  rows: CatalogRow[];
  chain: ModelChain;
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
 * that give the row one, and the enabled switch. Below 1024 rows are cards
 * with the switch on the first line.
 */
export function ModelCatalogTable({
  loadState,
  rows,
  chain,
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
              <DataCell variant="lead"><Skeleton className="size-6 rounded-full" /></DataCell>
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
          const canSelect = model.is_enabled && model.is_available && !chainDisabled;
          return (
            <DataTableRow
              key={model.id}
              data-testid="models-row"
              data-in-chain={role ? "true" : "false"}
              className={cn(!model.is_available && "text-[var(--text-3)]")}
            >
              <DataCell variant="lead">
                <ProviderIcon provider={model.provider} testId={`models-provider-icon-${model.id}`} />
              </DataCell>
              <DataCell variant="main">
                <span data-testid="models-row-name">{model.name}</span>
                <span className="hidden font-mono text-xs font-normal text-[var(--text-4)] lg:inline">{model.id}</span>
              </DataCell>
              <DataCell>{model.provider}</DataCell>
              <DataCell variant="num">{formatContextLength(model.context_length)}</DataCell>
              <DataCell variant="num" data-testid="models-row-pricing">
                <span className="lg:hidden">In </span>
                {formatPerMillion(model.pricing_input)}
              </DataCell>
              <DataCell variant="num">
                <span className="lg:hidden">Out </span>
                {formatPerMillion(model.pricing_output)}
              </DataCell>
              <DataCell className="overflow-visible">
                {role ? (
                  <Chip data-testid={`models-chain-role-${model.id}`}>{role}</Chip>
                ) : !model.is_available ? (
                  <span>Unavailable</span>
                ) : (
                  <span className="app-reveal -ml-2 flex items-center gap-0.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="px-2"
                      data-testid={`models-set-default-${model.id}`}
                      disabled={!canSelect}
                      onClick={() => onChainChange(setChainPrimary(chain, model.id))}
                    >
                      Use as primary
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="px-2"
                      data-testid={`models-add-fallback-${model.id}`}
                      disabled={!canSelect || model.id.startsWith("openrouter/") || fallbacksFull}
                      onClick={() => onChainChange(addFallback(chain, model.id))}
                    >
                      Add as fallback
                    </Button>
                  </span>
                )}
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
