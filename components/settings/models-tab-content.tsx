"use client";

import { useMemo, useState } from "react";
import { SearchField, SelectField, Toolbar } from "@/components/kit/controls";
import { EmptyState } from "@/components/kit/empty-state";
import {
  SettingsCard,
  SettingsGroupLabel,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { providerLabel } from "@/lib/models/provider-label";
import { useIsCompactShell } from "@/hooks/use-mobile";
import "./models-allowlist.css";

type ModelCatalogItem = {
  id: string;
  name: string;
  provider: string;
};

type ModelsTabContentProps = {
  modelsError: Error | undefined;
  canManageModels: boolean;
  busyKey: string | null;
  restrictModels: boolean;
  setRestrictModels: (value: boolean) => void;
  selectedModels: Set<string>;
  setSelectedModels: (fn: (current: Set<string>) => Set<string>) => void;
  catalog: ModelCatalogItem[];
  saveModelAllowlist: () => void;
};

function groupByProvider(models: ModelCatalogItem[]) {
  const groups = new Map<string, ModelCatalogItem[]>();
  for (const model of models) {
    const list = groups.get(model.provider);
    if (list) list.push(model);
    else groups.set(model.provider, [model]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** What to clear when the toolbar filters leave no models. */
function emptyFilterHint(searching: boolean, byProvider: boolean): string {
  if (searching && byProvider)
    return "Clear the search and choose All providers to see the whole catalog.";
  if (byProvider) return "Choose All providers to see the whole catalog.";
  return "Clear the search to see the whole catalog.";
}

/** Saves the allowlist; the page head carries it on desktop. */
export function SaveModelAllowlistButton({
  busyKey,
  saveModelAllowlist,
  className,
}: {
  busyKey: string | null;
  saveModelAllowlist: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      className={className}
      disabled={busyKey === "models"}
      onClick={() => void saveModelAllowlist()}
    >
      {busyKey === "models" ? "Saving..." : "Save model allowlist"}
    </Button>
  );
}

/**
 * The allowlist is one switch per catalog model, grouped by provider, behind
 * a master switch that turns restriction on. Nothing is saved until Save.
 */
export function ModelsTabContent({
  modelsError,
  canManageModels,
  busyKey,
  restrictModels,
  setRestrictModels,
  selectedModels,
  setSelectedModels,
  catalog,
  saveModelAllowlist,
}: ModelsTabContentProps) {
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState("all");
  const query = search.trim().toLowerCase();
  const providers = useMemo(
    () => [...new Set(catalog.map((model) => model.provider))].sort(),
    [catalog]
  );
  // The Provider select only shows from 1024px, so below that it never
  // filters; nor does a provider that left the catalog (a refetch).
  const compact = useIsCompactShell();
  const activeProvider =
    !compact && providers.includes(provider) ? provider : "all";
  const visible = useMemo(
    () =>
      catalog.filter(
        (model) =>
          (activeProvider === "all" || model.provider === activeProvider) &&
          (!query ||
            model.name.toLowerCase().includes(query) ||
            model.id.toLowerCase().includes(query) ||
            model.provider.toLowerCase().includes(query) ||
            providerLabel(model.provider).toLowerCase().includes(query))
      ),
    [catalog, activeProvider, query]
  );
  const groups = useMemo(() => groupByProvider(visible), [visible]);
  const allowedCount = catalog.filter((model) =>
    selectedModels.has(model.id)
  ).length;
  const canEdit = canManageModels && restrictModels;

  function setAll(allowed: boolean) {
    setSelectedModels((current) => {
      const next = new Set(current);
      for (const model of visible) {
        if (allowed) next.add(model.id);
        else next.delete(model.id);
      }
      return next;
    });
  }

  // Below 1024px the page head hides its actions: Save becomes the last
  // row of the last card, full width.
  const phoneSave = canManageModels ? (
    <div className="app-set-row set-allow-save lg:hidden">
      <SaveModelAllowlistButton
        busyKey={busyKey}
        saveModelAllowlist={saveModelAllowlist}
        className="h-10 w-full"
      />
    </div>
  ) : null;

  return (
    <SettingsSection title="Model allowlist">
      {modelsError && (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
          Unable to load model settings.
        </SettingsNote>
      )}
      {!canManageModels && (
        <SettingsNote lead={<SettingsStatus tone="neutral" />}>
          Only owners and admins can change the allowlist.
        </SettingsNote>
      )}
      <SettingsCard>
        <SettingsRow
          label={
            <label htmlFor="restrict-models" className="cursor-pointer">
              Restrict this team to selected models
            </label>
          }
          description="When off, members can run every model in the catalog."
          end={
            <Switch
              id="restrict-models"
              checked={restrictModels}
              disabled={!canManageModels}
              onCheckedChange={setRestrictModels}
            />
          }
        />
        {restrictModels ? null : phoneSave}
      </SettingsCard>
      {restrictModels ? (
        <>
          <Toolbar className="set-allow-toolbar">
            <SearchField
              label="Search models"
              value={search}
              onChange={setSearch}
              placeholder="Search models"
            />
            <SelectField
              label="Provider"
              className="max-lg:hidden"
              value={activeProvider}
              onChange={(event) => setProvider(event.target.value)}
            >
              <option value="all">All providers</option>
              {providers.map((id) => (
                <option key={id} value={id}>
                  {providerLabel(id)}
                </option>
              ))}
            </SelectField>
            <span className="app-meta lg:ml-auto">
              {allowedCount} of {catalog.length} allowed
            </span>
            {canEdit ? (
              <span className="flex items-center max-lg:ml-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAll(true)}
                >
                  Allow all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAll(false)}
                >
                  Allow none
                </Button>
              </span>
            ) : null}
          </Toolbar>
          <SettingsCard className="lg:max-h-[520px] lg:overflow-y-auto">
            {groups.length === 0 ? (
              <EmptyState
                title="No models match."
                text={emptyFilterHint(query !== "", activeProvider !== "all")}
              />
            ) : (
              groups.map(([groupProvider, models]) => (
                <div key={groupProvider} className="contents">
                  <SettingsGroupLabel
                    meta={`${models.filter((model) => selectedModels.has(model.id)).length} of ${models.length}`}
                  >
                    {providerLabel(groupProvider)}
                  </SettingsGroupLabel>
                  {models.map((model) => (
                    <SettingsRow
                      key={model.id}
                      label={
                        <label
                          htmlFor={`allow-${model.id}`}
                          className="cursor-pointer"
                        >
                          {model.name}
                        </label>
                      }
                      description={
                        <span className="font-mono">{model.id}</span>
                      }
                      end={
                        <Switch
                          id={`allow-${model.id}`}
                          disabled={!canEdit}
                          checked={selectedModels.has(model.id)}
                          onCheckedChange={(checked) => {
                            setSelectedModels((current) => {
                              const next = new Set(current);
                              if (checked) next.add(model.id);
                              else next.delete(model.id);
                              return next;
                            });
                          }}
                        />
                      }
                    />
                  ))}
                </div>
              ))
            )}
            {phoneSave}
          </SettingsCard>
        </>
      ) : null}
    </SettingsSection>
  );
}
