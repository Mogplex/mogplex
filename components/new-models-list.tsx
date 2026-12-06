"use client";

import { Switch } from "@/components/ui/switch";
import { useModels } from "@/hooks/use-models";
import type { NewModel } from "@/hooks/use-new-models";
import { formatContextLength, formatPerMillion } from "@/lib/models/model-catalog-view";
import { providerLabel } from "@/lib/models/provider-label";

type CatalogEntry = ReturnType<typeof useModels>["catalog"][number];

/**
 * `Anthropic · 200k context · $5.00 in / $25.00 out per 1M`, or as much of it
 * as the catalog knows; the provider alone until the catalog loads.
 */
export function newModelMeta(model: NewModel, entry: CatalogEntry | undefined) {
  const parts = [providerLabel(model.provider)];
  if (entry?.context_length) parts.push(`${formatContextLength(entry.context_length)} context`);
  if (entry?.pricing_input != null && entry.pricing_output != null) {
    parts.push(`${formatPerMillion(entry.pricing_input)} in / ${formatPerMillion(entry.pricing_output)} out per 1M`);
  }
  return parts.join(" · ");
}

/**
 * The announced models as 52px rows: name, the catalog meta line and an
 * enabled switch, so a model can be turned off in place. Mounted only while
 * the dialog is open, so the models list is not fetched for a closed dialog.
 */
export function NewModelsList({ models }: { models: NewModel[] }) {
  const { catalog, toggleModel } = useModels();
  const byId = new Map(catalog.map((entry) => [entry.id, entry]));

  return (
    <ul className="-mx-3 my-0 list-none p-0 text-[13px] leading-5 lg:-mt-1 lg:max-h-[272px] lg:overflow-auto">
      {models.map((model) => {
        const entry = byId.get(model.id);
        return (
          <li
            key={model.id}
            data-testid={`new-model-${model.id}`}
            className="app-list-row app-list-row--tall px-3 hover:bg-transparent"
          >
            <span className="app-list-row-main">
              <span className="app-list-row-title">{model.name}</span>
              <span className="app-list-row-sub">{newModelMeta(model, entry)}</span>
            </span>
            <Switch
              aria-label={`${model.name} enabled`}
              // The catalog row carries the saved state; until it loads the
              // model reads as on, which is what the announcement says.
              checked={entry?.is_enabled ?? true}
              disabled={!entry}
              onCheckedChange={(checked) => void toggleModel(model.id, checked)}
            />
          </li>
        );
      })}
    </ul>
  );
}
