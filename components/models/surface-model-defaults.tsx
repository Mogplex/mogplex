"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Edit, Flash, Group, Hashtag, Terminal } from "iconoir-react";
import { Panel, PanelHead } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { ModelChainPicker, type ChainCatalogModel } from "@/components/library/model-chain-picker";
import { fetchJsonObject } from "@/lib/client-fetch";
import type { ModelSettingsTargets } from "@/lib/models/settings-defaults";
import { MODEL_SURFACE_LABELS, type ModelSurface } from "@/lib/models/surface-defaults";

const url = "/api/settings/model-targets";
const followPrimary = "follow-primary";
type Surface = ModelSettingsTargets["surfaces"][number];

const SURFACE_ICONS: Record<ModelSurface, typeof Edit> = {
  chat: Edit,
  slack: Hashtag,
  cli: Terminal,
  control: Flash,
  agents: Group,
};

/**
 * Which model starts new conversations and runs on each surface: 44px rows
 * with the surface, its picker and whether it follows the primary or holds
 * a saved override. Below 1024 each surface is a ringed card: name and
 * state on the first line, the picker under the name.
 */
export function SurfaceModelDefaults({ catalog }: { catalog: ChainCatalogModel[] }) {
  const { data, error, isLoading, mutate } = useSWR<ModelSettingsTargets>(url,
    key => fetchJsonObject<ModelSettingsTargets>(key, "Unable to load surface models"),
    { refreshInterval: 0, shouldRetryOnError: false });
  const { mutate: refresh } = useSWRConfig();
  const [saving, setSaving] = useState<ModelSurface | null>(null);
  const [status, setStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const options: ChainCatalogModel[] = [
    { id: followPrimary, name: "Follow primary", provider: "", is_enabled: true, is_available: true },
    ...catalog.filter(model => model.is_enabled && model.is_available && !model.is_hidden),
  ];
  const overrides = data?.surfaces.filter(surface => !surface.followsPrimary).length ?? 0;

  async function save(surface: ModelSurface, choice: string) {
    if (saving) return;
    setSaving(surface);
    setSaveError("");
    setStatus("");
    let result: Surface;
    try {
      result = await fetchJsonObject<Surface>(url, "Unable to save surface model", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ surface, model: choice === followPrimary ? null : choice }),
      });
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Unable to save surface model");
      setSaving(null);
      return;
    }
    setStatus(`${MODEL_SURFACE_LABELS[surface]} saved.`);
    setSaving(null);
    await mutate(current => current ? { ...current, surfaces: current.surfaces.map(row => row.id === surface ? result : row) } : current, false);
    void refresh(key => key === "/api/settings" || (typeof key === "string" && key.startsWith("/api/settings?")) || (Array.isArray(key) && key[0] === "/api/models"))
      .catch(() => setStatus(`${MODEL_SURFACE_LABELS[surface]} saved. Reload to refresh model lists.`));
  }

  return <Panel flush aria-labelledby="surface-model-heading">
    <PanelHead meta={data ? `${overrides} ${overrides === 1 ? "override" : "overrides"}` : undefined}>
      <h2 id="surface-model-heading" className="m-0 text-sm font-medium">Defaults by surface</h2>
    </PanelHead>
    <p className="m-0 max-w-[720px] px-4 pt-3 pb-1 text-[13px] leading-5 text-[var(--text-3)] max-lg:px-3">Choose which model starts new conversations and runs. Follow primary uses the saved primary, including future changes. Existing conversations and configured channels, agents, or automation nodes keep their own model.</p>
    {isLoading ? <p role="status" className="app-meta m-0 px-4 py-3">Loading surface models...</p> : error ?
      <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">Unable to load surface models. <Button size="sm" variant="secondary" onClick={() => void mutate().catch(() => {})}>Retry</Button></div> :
      <ul className="m-0 list-none p-1 max-lg:flex max-lg:flex-col max-lg:gap-2 max-lg:p-2">
        {data?.surfaces.map(surface => {
          const label = MODEL_SURFACE_LABELS[surface.id];
          const Icon = SURFACE_ICONS[surface.id];
          const name = catalog.find(model => model.id === surface.model)?.name ?? surface.model ?? "No model available";
          return <li key={surface.id} data-testid={`surface-model-${surface.id}`} className="app-list-row app-list-row--tall gap-2.5 hover:bg-transparent max-lg:h-auto max-lg:flex-wrap max-lg:gap-y-1.5 max-lg:rounded-[10px] max-lg:px-3 max-lg:py-2.5 max-lg:shadow-[0_0_0_1px_var(--line)]">
            <span className="flex min-w-0 flex-none items-center gap-2.5 text-sm text-[var(--text-1)] lg:w-[226px]">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-[var(--text-3)]" />
              {label}
            </span>
            <span className="flex min-w-0 max-lg:order-2 max-lg:basis-full max-lg:pl-[26px]">
              <ModelChainPicker label={`${label} model`} model={{ id: surface.model ?? "", name: surface.followsPrimary ? `Follow primary · ${name}` : name }} options={options} disabled={saving !== null} onSelect={choice => void save(surface.id, choice)} className="max-w-full" />
            </span>
            <span className="app-meta ml-auto flex-none text-right lg:w-[132px]">{saving === surface.id ? "Saving..." : surface.followsPrimary ? "Follows saved primary" : "Saved override"}</span>
          </li>;
        })}
      </ul>}
    {/* The live region stays mounted; the strip only shows when it has something to say. */}
    <div className={status || saveError ? "flex min-h-9 items-center gap-3 border-t border-[var(--line)] px-4 py-1" : "sr-only"}>
      {saveError && <p role="alert" className="m-0 text-xs text-[var(--bad)]">{saveError}</p>}
      <p role="status" aria-live="polite" className="app-meta m-0">{status}</p>
    </div>
  </Panel>;
}
