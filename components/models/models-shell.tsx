"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { Chip } from "@/components/kit/controls";
import { Page, PageHead } from "@/components/kit/page-head";
import { StatusIcon } from "@/components/kit/status-icon";
import { SubNav } from "@/components/kit/subnav";
import { useModels } from "@/hooks/use-models";
import { scopedHref } from "@/lib/scoped-href";
import { ModelChainProvider, useModelChainContext } from "./model-chain-context";

export const MODELS_TABS = [
  {
    id: "catalog",
    subpath: "/models/catalog",
    label: "Catalog",
    description: "Every model the gateway can reach, with pricing and state.",
  },
  {
    id: "configuration",
    subpath: "/models/configuration",
    label: "Configuration",
    description: "Primary model, ordered fallbacks, and catalog policy.",
  },
] as const;

function DraftIndicator() {
  const chain = useModelChainContext();
  if (!chain.dirty) return null;
  return (
    <Chip data-testid="models-draft-indicator">
      <StatusIcon state="draft" className="size-3" />
      Unsaved routing changes
    </Chip>
  );
}

function ModelsHead() {
  const { scope } = useParams<{ scope: string }>();
  const { catalog } = useModels();
  const visible = catalog.filter(
    (model) => model.is_hidden !== true && typeof model.is_enabled === "boolean"
  ).length;
  return (
    <PageHead
      title="Models"
      description="Choose what runs by default, what the gateway falls back to, and which catalog models your agents may use."
      actions={<DraftIndicator />}
    >
      <SubNav
        label="Models sections"
        items={MODELS_TABS.map((tab) => ({
          id: tab.id,
          href: scopedHref(scope, tab.subpath),
          label: tab.label,
          count: tab.id === "catalog" && visible > 0 ? visible : undefined,
          match: "prefix",
          testId: `models-tab-${tab.id}`,
        }))}
      />
    </PageHead>
  );
}

/** The Models page: one head with Catalog / Configuration as the sub-nav. */
export function ModelsShell({ children }: { children: ReactNode }) {
  return (
    <ModelChainProvider>
      <Page>
        <ModelsHead />
        {children}
      </Page>
    </ModelChainProvider>
  );
}
