"use client";

import { ArrowDown, ArrowUp, Xmark } from "iconoir-react";
import { Panel, PanelHead } from "@/components/kit/panel";
import { StatusDot } from "@/components/kit/status-dot";
import { Button } from "@/components/ui/button";
import { ACCOUNT_FALLBACK_MODEL_MAX_COUNT } from "@/lib/models/fallback-limits";
import { ModelChainPicker, type ChainCatalogModel } from "./model-chain-picker";
import { addFallback, chainIncludes, moveFallback, removeFallback, replaceFallback, setChainPrimary, type ModelChain } from "./model-chain";

export { addFallback, chainIncludes, chainsEqual, moveFallback, removeFallback, replaceFallback, setChainPrimary } from "./model-chain";
export type { ModelChain } from "./model-chain";

type Props = {
  value: ModelChain;
  catalog: ChainCatalogModel[];
  onChange: (chain: ModelChain) => void;
  onSave: () => void;
  onDiscard: () => void;
  onRetry: () => void;
  dirty: boolean;
  saving: boolean;
  loading: boolean;
  loadError: boolean;
  status: string;
};

/**
 * Primary and ordered fallbacks as 44px rows in a flush panel: the step label,
 * the picker, the reorder and remove controls, and the step's catalog state
 * at the end. Save and Discard sit in the panel foot beside the status line.
 */
export function ModelChainEditor({ value, catalog, onChange, onSave, onDiscard, onRetry, dirty, saving, loading, loadError, status }: Props) {
  const enabled = catalog.filter(model => model.is_enabled && model.is_available && !model.is_hidden);
  const unused = enabled.filter(model => !chainIncludes(value, model.id));
  const fallbackOptions = unused.filter(model => !model.id.startsWith("openrouter/"));
  const invalid = [value.primary, ...value.fallbacks].some(id => !enabled.some(model => model.id === id));

  function row(id: string, index: number) {
    const primary = index === -1;
    const model = catalog.find(item => item.id === id);
    const warning = model && !model.is_enabled ? "Disabled in catalog" : id && (!model || !model.is_available || model.is_hidden) ? "Unavailable in catalog" : null;
    const label = primary ? "Primary" : `Fallback ${index + 1}`;
    return <li key={primary ? "primary" : id} className="app-list-row app-list-row--tall gap-x-3 gap-y-1 hover:bg-transparent max-lg:h-auto max-lg:flex-wrap max-lg:py-2">
      <span className="w-20 flex-none text-xs text-[var(--text-3)]">{label}</span>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <ModelChainPicker label={label} model={id ? { id, name: model?.name ?? id } : undefined} disabled={saving} className="max-w-[380px]"
          options={primary ? enabled : enabled.filter(item => !item.id.startsWith("openrouter/") && (item.id === id || !chainIncludes(value, item.id)))}
          onSelect={next => onChange(primary ? setChainPrimary(value, next) : replaceFallback(value, index, next))} />
        {!primary && <div className="flex shrink-0 items-center">
          <Button type="button" size="icon-sm" variant="ghost" disabled={saving || index === 0} aria-label={`Move fallback ${index + 1} up`} onClick={() => onChange(moveFallback(value, index, -1))}><ArrowUp aria-hidden="true" /></Button>
          <Button type="button" size="icon-sm" variant="ghost" disabled={saving || index === value.fallbacks.length - 1} aria-label={`Move fallback ${index + 1} down`} onClick={() => onChange(moveFallback(value, index, 1))}><ArrowDown aria-hidden="true" /></Button>
          <Button type="button" size="icon-sm" variant="ghost" disabled={saving} aria-label={`Remove fallback ${index + 1}`} onClick={() => onChange(removeFallback(value, index))}><Xmark aria-hidden="true" /></Button>
        </div>}
      </div>
      <span className="app-meta flex flex-none items-center gap-1.5 max-lg:ml-[92px]">
        <StatusDot tone={warning ? "warn" : id ? "ok" : "empty"} />
        {warning ?? (id ? "Ready" : "Not set")}
      </span>
    </li>;
  }

  return <Panel flush aria-labelledby="model-chain-heading" className="w-full max-w-[760px]" data-testid="model-routing-settings">
    <PanelHead meta={`${value.fallbacks.length} of ${ACCOUNT_FALLBACK_MODEL_MAX_COUNT} fallbacks`}>
      <h2 id="model-chain-heading" className="m-0 text-sm font-medium">Default and fallbacks</h2>
    </PanelHead>
    <p className="m-0 max-w-[72ch] px-4 pt-3 pb-1 text-sm text-[var(--text-3)]">New automation nodes start on the primary. If a request fails, the gateway tries fallbacks in order. Nodes with their own model are not affected.</p>
    {loading ? <p role="status" className="app-meta m-0 px-4 py-3">Loading model chain...</p> : loadError ?
      <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">Unable to load model chain. <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button></div> : <>
        <ol className="m-0 list-none p-1">
          {row(value.primary, -1)}
          {value.fallbacks.map((id, index) => row(id, index))}
          <li className="app-list-row app-list-row--tall gap-3 hover:bg-transparent">
            <span className="w-20 flex-none max-lg:hidden" aria-hidden="true" />
            <ModelChainPicker label="Add a fallback" options={fallbackOptions} disabled={saving || value.fallbacks.length >= ACCOUNT_FALLBACK_MODEL_MAX_COUNT || fallbackOptions.length === 0}
              onSelect={id => onChange(addFallback(value, id))} />
            <span className="app-meta text-[var(--text-4)]">{value.fallbacks.length}/{ACCOUNT_FALLBACK_MODEL_MAX_COUNT}</span>
          </li>
        </ol>
        <div className="flex min-h-11 flex-wrap items-center gap-2 border-t border-[var(--line)] py-1.5 pr-2 pl-4">
          <p role="status" aria-live="polite" className="app-meta m-0 min-w-0 flex-1">{status || (dirty ? "Unsaved changes." : "")}</p>
          <Button size="sm" variant="ghost" disabled={!dirty || saving} onClick={onDiscard}>Discard</Button>
          <Button size="sm" disabled={!dirty || saving || invalid} onClick={onSave}>{saving ? "Saving..." : "Save chain"}</Button>
        </div>
      </>}
  </Panel>;
}
