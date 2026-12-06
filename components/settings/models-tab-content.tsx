"use client";

import { useMemo, useState } from "react";
import { Chip, SearchField, Toolbar } from "@/components/kit/controls";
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
  const query = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      query
        ? catalog.filter(
            (model) =>
              model.name.toLowerCase().includes(query) ||
              model.id.toLowerCase().includes(query) ||
              model.provider.toLowerCase().includes(query)
          )
        : catalog,
    [catalog, query]
  );
  const groups = useMemo(() => groupByProvider(visible), [visible]);
  const allowedCount = catalog.filter((model) => selectedModels.has(model.id)).length;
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

  const saveButton = canManageModels ? (
    <Button
      type="button"
      size="sm"
      disabled={busyKey === "models"}
      onClick={() => void saveModelAllowlist()}
    >
      {busyKey === "models" ? "Saving..." : "Save model allowlist"}
    </Button>
  ) : undefined;

  return (
    <SettingsSection
      title="Model allowlist"
      description="Limit which catalog models members can run in this team."
      actions={saveButton}
    >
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
          description={
            restrictModels
              ? `${allowedCount} of ${catalog.length} models allowed. Members see only these.`
              : "Members can run any model in the catalog."
          }
          end={
            <Switch
              id="restrict-models"
              checked={restrictModels}
              disabled={!canManageModels}
              onCheckedChange={setRestrictModels}
            />
          }
        />
      </SettingsCard>
      {restrictModels ? (
        <>
          <Toolbar>
            <SearchField
              label="Search models"
              value={search}
              onChange={setSearch}
              placeholder="Search models…"
            />
            <span className="app-meta">
              {allowedCount} of {catalog.length} allowed
            </span>
            {canEdit ? (
              <span className="ml-auto flex items-center gap-1.5">
                <Chip onClick={() => setAll(true)}>Allow all</Chip>
                <Chip onClick={() => setAll(false)}>Allow none</Chip>
              </span>
            ) : null}
          </Toolbar>
          <SettingsCard className="max-h-[520px] overflow-y-auto">
            {groups.length === 0 ? (
              <EmptyState title="No models match." text="Clear the search to see the whole catalog." />
            ) : (
              groups.map(([provider, models]) => (
                <div key={provider} className="contents">
                  <SettingsGroupLabel
                    meta={`${models.filter((model) => selectedModels.has(model.id)).length} of ${models.length}`}
                  >
                    {provider}
                  </SettingsGroupLabel>
                  {models.map((model) => (
                    <SettingsRow
                      key={model.id}
                      label={
                        <label htmlFor={`allow-${model.id}`} className="cursor-pointer">
                          {model.name}
                        </label>
                      }
                      description={<span className="font-mono">{model.id}</span>}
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
          </SettingsCard>
        </>
      ) : null}
      {saveButton ? (
        <div className="mt-3 flex justify-end lg:hidden">{saveButton}</div>
      ) : null}
    </SettingsSection>
  );
}
