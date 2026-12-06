"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { ArrowRight } from "iconoir-react";
import { Panel, PanelHead } from "@/components/kit/panel";
import { ModelChainEditor } from "@/components/library/model-chain-editor";
import { NewModelsPolicy } from "@/components/models/new-models-policy";
import { useModels } from "@/hooks/use-models";
import { providerLabel } from "@/lib/models/provider-label";
import { scopedHref } from "@/lib/scoped-href";
import { useModelChainContext } from "./model-chain-context";
import { RoutingPreview, type RoutingStep } from "./routing-preview";
import { SurfaceModelDefaults } from "./surface-model-defaults";

/**
 * Configuration tab: the chain editor and the surface defaults in the main
 * column, the request order and the catalog policy in a 340px side column
 * from 1280; everything stacks below that.
 */
export function ModelConfiguration() {
  const chain = useModelChainContext();
  const { catalog } = useModels();
  const { scope } = useParams<{ scope: string }>();

  const steps = useMemo<RoutingStep[]>(() => {
    const describe = (id: string, label: string): RoutingStep => {
      if (!id) return { id, label, name: "Choose a model", provider: null, state: "empty" };
      const model = catalog.find((item) => item.id === id);
      const state: RoutingStep["state"] = !model || !model.is_available || model.is_hidden
        ? "unavailable"
        : model.is_enabled
          ? "ready"
          : "disabled";
      return { id, label, name: model?.name ?? id, provider: model ? providerLabel(model.provider) : null, state };
    };
    return [
      describe(chain.value.primary, "Primary"),
      ...chain.value.fallbacks.map((id, index) => describe(id, `Fallback ${index + 1}`)),
    ];
  }, [catalog, chain.value]);

  const enabledCount = catalog.filter((model) => model.is_enabled && model.is_hidden !== true).length;
  const visibleCount = catalog.filter((model) => model.is_hidden !== true).length;

  return (
    <div data-testid="models-configuration" className="mt-4 grid w-full min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <ModelChainEditor {...chain} catalog={catalog} />
        <SurfaceModelDefaults catalog={catalog} />
      </div>

      <div className="min-w-0 space-y-4">
        <RoutingPreview steps={steps} />

        <Panel flush aria-labelledby="catalog-policy-heading">
          <PanelHead>
            <h2 id="catalog-policy-heading" className="m-0 text-sm font-medium">Catalog policy</h2>
          </PanelHead>
          <NewModelsPolicy />
          <div className="flex min-h-11 items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-1.5 text-xs">
            <span className="text-[var(--text-3)]">
              <span className="font-medium tabular-nums text-[var(--text-1)]">{enabledCount}</span> of {visibleCount} models enabled
            </span>
            <Link href={scopedHref(scope, "/models/catalog")} className="inline-flex items-center gap-1 text-[var(--text-1)] hover:underline">
              Open catalog
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
