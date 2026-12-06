"use client";

import { FilterList } from "iconoir-react";
import { Field, Segmented, SelectField } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { providerLabel } from "@/lib/models/provider-label";
import type { CatalogFilters, ModelStateFilter, PricingFilter, SortDirection, SortKey } from "@/lib/models/model-catalog-view";

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = { search: "", provider: "all", state: "all", pricing: "all" };

type Props = {
  filters: CatalogFilters;
  providers: string[];
  sortKey: SortKey;
  sortDirection: SortDirection;
  onFilter: <K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]) => void;
  onSortKey: (key: SortKey) => void;
  onSortDirection: (direction: SortDirection) => void;
  onReset: () => void;
};

/** `testId` prefixes keep the inline (desktop) and sheet (phone) copies apart. */
type Variant = { prefix: string; className?: string; id?: string };

function ProviderSelect({ id, filters, providers, onFilter, prefix, className }: Props & Variant) {
  return (
    <SelectField id={id} data-testid={`${prefix}provider-filter`} label="Provider" className={className} value={filters.provider} onChange={(event) => onFilter("provider", event.target.value)}>
      <option value="all">All providers</option>
      {providers.map((provider) => (
        <option key={provider} value={provider}>{providerLabel(provider)}</option>
      ))}
    </SelectField>
  );
}

function StateSelect({ id, filters, onFilter, prefix, className }: Props & Variant) {
  return (
    <SelectField id={id} data-testid={`${prefix}enabled-filter`} label="State" className={className} value={filters.state} onChange={(event) => onFilter("state", event.target.value as ModelStateFilter)}>
      <option value="all">All states</option>
      <option value="default">Primary</option>
      <option value="enabled">Enabled</option>
      <option value="disabled">Disabled</option>
    </SelectField>
  );
}

function PricingSelect({ id, filters, onFilter, prefix, className }: Props & Variant) {
  return (
    <SelectField id={id} data-testid={`${prefix}pricing-filter`} label="Pricing" className={className} value={filters.pricing} onChange={(event) => onFilter("pricing", event.target.value as PricingFilter)}>
      <option value="all">Any pricing</option>
      <option value="priced">Has pricing</option>
      <option value="unpriced">No pricing</option>
    </SelectField>
  );
}

function SortSelect({ id, sortKey, onSortKey, prefix, className }: Props & Variant) {
  return (
    <SelectField id={id} data-testid={`${prefix}sort-key`} label="Sort by" className={className} value={sortKey} onChange={(event) => onSortKey(event.target.value as SortKey)}>
      <option value="provider">Sort: provider</option>
      <option value="name">Sort: model</option>
      <option value="state">Sort: state</option>
      <option value="context_length">Sort: context</option>
      <option value="pricing_input">Sort: input price</option>
      <option value="pricing_output">Sort: output price</option>
      <option value="is_enabled">Sort: enabled</option>
    </SelectField>
  );
}

function DirectionToggle({ sortDirection, onSortDirection, prefix, className }: Props & Variant) {
  return (
    <span data-testid={`${prefix}sort-direction`} className={prefix === "models-" ? "inline-flex" : "flex"}>
      <Segmented
        label="Sort direction"
        value={sortDirection}
        onChange={onSortDirection}
        className={className}
        options={[
          { value: "asc", label: "Asc" },
          { value: "desc", label: "Desc" },
        ]}
      />
    </span>
  );
}

/** Number of filters that differ from the defaults (search excluded). */
function activeCount(filters: CatalogFilters) {
  return (["provider", "state", "pricing"] as const).filter((key) => filters[key] !== DEFAULT_CATALOG_FILTERS[key]).length;
}

/**
 * The catalog's provider, state, pricing and sort controls. From 1024 they
 * sit inline in the toolbar as 28px controls; below it one 28px `Filters`
 * control opens them in a bottom sheet with 40px fields.
 */
export function CatalogFilterControls(props: Props) {
  const active = activeCount(props.filters);
  const field = "w-full [&>select]:h-10 [&>select]:w-full";
  return (
    <>
      <div className="contents max-lg:hidden">
        <ProviderSelect {...props} prefix="models-" />
        <StateSelect {...props} prefix="models-" />
        <PricingSelect {...props} prefix="models-" />
        <SortSelect {...props} prefix="models-" />
        <DirectionToggle {...props} prefix="models-" />
      </div>
      <Sheet>
        <SheetTrigger asChild>
          <button type="button" data-testid="models-filters-open" aria-label={active > 0 ? `Filters, ${active} active` : undefined} className="inline-flex h-7 flex-none items-center gap-1.5 rounded-lg bg-[var(--wash)] px-2.5 text-sm font-medium text-[var(--text-2)] hover:text-[var(--text-1)] focus-visible:outline-2 focus-visible:outline-[var(--ring)] lg:hidden">
            <FilterList aria-hidden="true" className="size-3.5 text-[var(--text-3)]" />
            Filters
            {active > 0 ? <span className="app-count">{active}</span> : null}
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" resizable={false} data-testid="models-filters-sheet" className="max-h-[calc(100dvh-48px)] gap-0 overflow-y-auto rounded-t-xl p-0">
          <div className="flex h-14 items-center border-b border-[var(--line)] px-4">
            <SheetTitle className="text-[15px]">Filters</SheetTitle>
          </div>
          <SheetDescription className="sr-only">Filter and sort the model catalog.</SheetDescription>
          <div className="grid gap-4 p-4">
            <Field label="Provider"><ProviderSelect {...props} prefix="models-sheet-" className={field} /></Field>
            <Field label="State"><StateSelect {...props} prefix="models-sheet-" className={field} /></Field>
            <Field label="Pricing"><PricingSelect {...props} prefix="models-sheet-" className={field} /></Field>
            <Field label="Sort by"><SortSelect {...props} prefix="models-sheet-" className={field} /></Field>
            <div className="app-field">
              <span className="app-field-label">Direction</span>
              <DirectionToggle {...props} prefix="models-sheet-" className="w-full [&>button]:h-10 [&>button]:flex-1 [&>button]:justify-center" />
            </div>
          </div>
          <div className="flex gap-2 border-t border-[var(--line)] px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <Button type="button" variant="ghost" className="h-10 flex-1" disabled={active === 0 && props.sortKey === "provider" && props.sortDirection === "asc"} onClick={props.onReset}>Reset</Button>
            <SheetClose asChild>
              <Button type="button" className="h-10 flex-1">Show results</Button>
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
