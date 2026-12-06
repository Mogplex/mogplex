"use client";

import { useCallback, useMemo, useState } from "react";
import { SearchField, Toolbar } from "@/components/kit/controls";
import { StatTile, StatTiles } from "@/components/kit/stat-tiles";
import { Skeleton } from "@/components/ui/skeleton";
import { useModels } from "@/hooks/use-models";
import { chainIncludes } from "@/components/library/model-chain";
import { CatalogFilterControls, DEFAULT_CATALOG_FILTERS } from "./catalog-filters";
import { ChainDraftBar } from "./chain-draft-bar";
import { useModelChainContext } from "./model-chain-context";
import { ModelCatalogTable } from "./model-catalog-table";
import {
  defaultDirectionFor,
  filterCatalog,
  sortCatalog,
  timeAgo,
  type CatalogFilters,
  type CatalogRow,
  type SortDirection,
  type SortKey,
} from "@/lib/models/model-catalog-view";

const valueSkeleton = <Skeleton className="mt-1 h-5 w-12" />;

/**
 * Catalog tab: four stat tiles, a 28px filter row (a Filters sheet below
 * 1024) and the model table, with the floating chain bar once a row edits
 * the routing chain.
 */
export function ModelCatalog() {
  const chain = useModelChainContext();
  const defaultModel = chain.value.primary;
  const { catalog, toggleModel, isLoading, error } = useModels();
  // No counts or empty-filter message until the catalog has loaded once.
  const loading = isLoading && catalog.length === 0;
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_CATALOG_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>("provider");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // Hidden models (retired by the gateway sync or a policy migration) cannot be
  // toggled or routed to, so they are excluded from the table.
  const visible = useMemo<CatalogRow[]>(
    () => catalog.filter((model): model is CatalogRow => model.is_hidden !== true && typeof model.is_enabled === "boolean"),
    [catalog]
  );
  const providers = useMemo(
    () => Array.from(new Set(visible.map((model) => model.provider))).sort((a, b) => a.localeCompare(b)),
    [visible]
  );
  const rows = useMemo(
    () => sortCatalog(filterCatalog(visible, filters, defaultModel), sortKey, sortDirection, defaultModel),
    [visible, filters, defaultModel, sortKey, sortDirection]
  );
  const enabledCount = useMemo(() => visible.filter((model) => model.is_enabled).length, [visible]);
  const inChainCount = useMemo(() => visible.filter((model) => chainIncludes(chain.value, model.id)).length, [visible, chain.value]);
  const latestRecommendation = useMemo(() => {
    const stamps = visible
      .map((model) => model.recommended_at)
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .sort((left, right) => new Date(right).getTime() - new Date(left).getTime());
    return stamps[0] ?? null;
  }, [visible]);
  const nameOf = useCallback(
    (id: string) => catalog.find((model) => model.id === id)?.name ?? id,
    [catalog]
  );

  const handleSort = (next: SortKey) => {
    if (next === sortKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(next);
    setSortDirection(defaultDirectionFor(next));
  };
  const setFilter = <K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));

  return (
    <div data-testid="models-content" className="w-full min-w-0">
      <section aria-label="Catalog summary" className="mt-4">
        <StatTiles data-testid="models-tiles" className="max-lg:[&_.app-stat-meta]:hidden">
          <StatTile
            label="Enabled"
            value={loading ? valueSkeleton : enabledCount}
            meta={loading ? undefined : `of ${visible.length} ${visible.length === 1 ? "model" : "models"}`}
          />
          <StatTile
            label="Providers"
            value={loading ? valueSkeleton : providers.length}
            meta={loading ? undefined : "Synced from AI Gateway"}
          />
          <StatTile
            label="In routing chain"
            value={loading ? valueSkeleton : inChainCount}
            meta={loading ? undefined : defaultModel ? `Primary: ${nameOf(defaultModel)}` : "No primary set"}
          />
          <StatTile
            data-testid="models-recommendation-freshness"
            label="Showing"
            value={loading ? <Skeleton className="mt-1 h-5 w-28" /> : `${rows.length} of ${visible.length} models`}
            meta={
              loading
                ? undefined
                : latestRecommendation
                  ? `Recommendations refreshed ${timeAgo(latestRecommendation)}`
                  : "Catalog synced from the gateway"
            }
          />
        </StatTiles>
      </section>

      <Toolbar className="mt-2 flex-nowrap lg:flex-wrap">
        <SearchField
          label="Search models"
          placeholder="Search models, providers, IDs, capabilities..."
          value={filters.search}
          onChange={(value) => setFilter("search", value)}
          testId="models-search"
          className="min-w-0 flex-1 lg:max-w-[560px]"
        />
        <CatalogFilterControls
          filters={filters}
          providers={providers}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onFilter={setFilter}
          onSortKey={handleSort}
          onSortDirection={setSortDirection}
          onReset={() => {
            setFilters((current) => ({ ...DEFAULT_CATALOG_FILTERS, search: current.search }));
            setSortKey("provider");
            setSortDirection("asc");
          }}
        />
      </Toolbar>

      <ModelCatalogTable
        loadState={loading ? "loading" : error && catalog.length === 0 ? "failed" : "loaded"}
        rows={rows}
        chain={chain.value}
        savedChain={chain.saved}
        chainDisabled={chain.disabled}
        chainSaving={chain.saving}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSort={handleSort}
        onChainChange={chain.onChange}
        onToggle={(id, enabled) => void toggleModel(id, enabled)}
      />

      <ChainDraftBar modelName={nameOf} />
    </div>
  );
}
