"use client";

import { useRef } from "react";
import { Reorder } from "motion/react";
import { Panel, PanelHead } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { ACCOUNT_FALLBACK_MODEL_MAX_COUNT } from "@/lib/models/fallback-limits";
import { describeChainChange } from "@/lib/models/chain-change";
import { providerLabel } from "@/lib/models/provider-label";
import { cn } from "@/lib/utils";
import { ModelChainPicker, type ChainCatalogModel } from "./model-chain-picker";
import { FallbackChainRow, PrimaryChainRow, type ChainStepState } from "./model-chain-row";
import { addFallback, chainIncludes, moveFallback, removeFallback, replaceFallback, setChainPrimary, type ModelChain } from "./model-chain";

export { addFallback, chainIncludes, chainsEqual, moveFallback, removeFallback, replaceFallback, setChainPrimary } from "./model-chain";
export type { ModelChain } from "./model-chain";

type Props = {
  value: ModelChain;
  /** The chain as last loaded or saved: steps that differ from it read Unsaved. */
  saved?: ModelChain;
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

const PICKER_CLASS = "flex-1 max-w-[380px]";

/**
 * Primary and ordered fallbacks as 44px rows in a flush panel: a grip that
 * drags (or arrow-keys) a fallback into place, the step label, the picker,
 * the step's state icon and a remove control. Save and Discard sit in the
 * panel foot beside the status line.
 */
export function ModelChainEditor({ value, saved, catalog, onChange, onSave, onDiscard, onRetry, dirty, saving, loading, loadError, status }: Props) {
  const rowsRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const enabled = catalog.filter(model => model.is_enabled && model.is_available && !model.is_hidden);
  const unused = enabled.filter(model => !chainIncludes(value, model.id));
  const fallbackOptions = unused.filter(model => !model.id.startsWith("openrouter/"));
  const invalid = [value.primary, ...value.fallbacks].some(id => !enabled.some(model => model.id === id));

  function stepState(id: string, savedId: string | undefined): ChainStepState {
    if (!id) return { icon: "empty", text: "Not set" };
    const model = catalog.find(item => item.id === id);
    if (model && !model.is_enabled) return { icon: "warn", text: "Disabled in catalog" };
    if (!model || !model.is_available || model.is_hidden) return { icon: "warn", text: "Unavailable in catalog" };
    if (saved && savedId !== id) return { icon: "draft", text: "Unsaved" };
    return { icon: "done", text: "Ready" };
  }

  function picker(id: string, label: string, options: ChainCatalogModel[], onSelect: (next: string) => void) {
    const model = catalog.find(item => item.id === id);
    return <ModelChainPicker label={label} disabled={saving} className={PICKER_CLASS} options={options} onSelect={onSelect}
      model={id ? { id, name: model?.name ?? id, provider: model ? providerLabel(model.provider) : undefined } : undefined} />;
  }

  function remove(index: number) {
    onChange(removeFallback(value, index));
    // Keep keyboard focus in the list: the next fallback's grip, else the
    // previous one's, else the add picker.
    const remaining = value.fallbacks.length - 1;
    const target = remaining === 0 ? null : Math.min(index, remaining - 1) + 1;
    requestAnimationFrame(() => {
      const selector = target ? `[aria-label="Reorder fallback ${target}"]` : '[aria-label="Add a fallback"]';
      const next = rowsRef.current?.querySelector<HTMLButtonElement>(selector);
      if (next && !next.disabled) next.focus();
      else headingRef.current?.focus();
    });
  }

  function move(index: number, direction: -1 | 1) {
    onChange(moveFallback(value, index, direction));
    // The row moves in the DOM; keep keyboard focus on its grip.
    requestAnimationFrame(() => {
      rowsRef.current?.querySelector<HTMLButtonElement>(`[aria-label="Reorder fallback ${index + direction + 1}"]`)?.focus();
    });
  }

  const count = value.fallbacks.length;
  return <Panel flush aria-labelledby="model-chain-heading" className="w-full" data-testid="model-routing-settings">
    <PanelHead meta={`${count} of ${ACCOUNT_FALLBACK_MODEL_MAX_COUNT} fallbacks`}>
      <h2 id="model-chain-heading" ref={headingRef} tabIndex={-1} className="m-0 text-sm font-medium outline-none">Default and fallbacks</h2>
    </PanelHead>
    <p className="m-0 max-w-[720px] px-4 pt-3 pb-1 text-[13px] leading-5 text-[var(--text-3)] max-lg:px-3">New automation nodes start on the primary. If a request fails, the gateway tries fallbacks in order. Nodes with their own model are not affected.</p>
    <p id="model-chain-reorder-hint" className="sr-only">Drag, or press the up and down arrow keys, to change the fallback order.</p>
    {loading ? <p role="status" className="app-meta m-0 px-4 py-3">Loading model chain...</p> : loadError ?
      <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">Unable to load model chain. <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button></div> : <>
        <div ref={rowsRef} className="p-1">
          <ol className="m-0 list-none p-0">
            <PrimaryChainRow state={stepState(value.primary, saved?.primary)}
              picker={picker(value.primary, "Primary", enabled, next => onChange(setChainPrimary(value, next)))} />
          </ol>
          <Reorder.Group as="ol" axis="y" values={value.fallbacks} onReorder={fallbacks => onChange({ ...value, fallbacks })} className="m-0 list-none p-0" aria-label="Fallbacks">
            {value.fallbacks.map((id, index) => <FallbackChainRow key={id} id={id} index={index} count={count} disabled={saving}
              state={stepState(id, saved?.fallbacks[index])}
              picker={picker(id, `Fallback ${index + 1}`, enabled.filter(item => !item.id.startsWith("openrouter/") && (item.id === id || !chainIncludes(value, item.id))), next => onChange(replaceFallback(value, index, next)))}
              onMove={direction => move(index, direction)}
              onRemove={() => remove(index)} />)}
          </Reorder.Group>
          <div className="app-list-row app-list-row--tall gap-2.5 hover:bg-transparent max-lg:gap-2 max-lg:pr-1 max-lg:pl-2">
            <span aria-hidden="true" className="w-4 flex-none" />
            <ModelChainPicker label="Add a fallback" options={fallbackOptions} disabled={saving || count >= ACCOUNT_FALLBACK_MODEL_MAX_COUNT || fallbackOptions.length === 0}
              onSelect={id => onChange(addFallback(value, id))} />
            <span className="text-xs text-[var(--text-4)] tabular-nums">{count} / {ACCOUNT_FALLBACK_MODEL_MAX_COUNT}</span>
          </div>
        </div>
        <div className="flex min-h-11 flex-wrap items-center gap-2 border-t border-[var(--line)] py-1.5 pr-2 pl-4 max-lg:justify-end max-lg:pl-2">
          <p role="status" aria-live="polite" className={cn("app-meta m-0 min-w-0 flex-1", status ? "max-lg:basis-full" : "max-lg:sr-only")}>{status || (dirty ? (saved ? describeChainChange(value, saved, id => catalog.find(model => model.id === id)?.name ?? id) : "Unsaved changes.") : "")}</p>
          <Button size="sm" variant="ghost" className="max-lg:h-10 max-lg:px-4" disabled={!dirty || saving} onClick={onDiscard}>Discard</Button>
          <Button size="sm" className="max-lg:h-10 max-lg:px-5" disabled={!dirty || saving || invalid} onClick={onSave}>{saving ? "Saving..." : "Save chain"}</Button>
        </div>
      </>}
  </Panel>;
}
