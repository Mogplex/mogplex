"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight } from "iconoir-react";
import { Button } from "@/components/ui/button";
import { scopedHref } from "@/lib/scoped-href";
import { cn } from "@/lib/utils";
import { useModelChainContext } from "./model-chain-context";

/**
 * Floating save bar for chain edits started from the catalog table: sticky at
 * the bottom of the scrolling content (full width on phones). It stays
 * mounted after a save so the confirmation is announced where the edit began.
 */
export function ChainDraftBar({ modelName }: { modelName: (id: string) => string }) {
  const chain = useModelChainContext();
  const { scope } = useParams<{ scope: string }>();
  if (!chain.dirty && !chain.status) return null;
  const { primary, fallbacks } = chain.value;
  return (
    <div
      data-testid="models-chain-draft-bar"
      className="sticky bottom-0 z-20 -mx-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--line)] bg-[var(--float-bg)] px-4 py-2.5 lg:bottom-3 lg:mx-0 lg:flex-nowrap lg:rounded-[10px] lg:border-0 lg:py-2 lg:pr-2 lg:shadow-[var(--shadow-float)]"
    >
      <div className="min-w-0 flex-1 basis-full lg:basis-auto">
        <div className="text-sm font-medium text-[var(--text-1)]">
          {chain.dirty ? "Routing chain changed" : "Routing chain"}
        </div>
        <div className="app-meta truncate">
          <span className="text-[var(--text-2)]">{modelName(primary) || "No primary"}</span>
          {fallbacks.map((id) => (
            <span key={id}>
              <span aria-hidden className="mx-1 text-[var(--text-4)]">→</span>
              {modelName(id)}
            </span>
          ))}
        </div>
      </div>
      <p role="status" aria-live="polite" className={cn("app-meta", !chain.status && "max-lg:sr-only")}>
        {chain.status || (chain.dirty ? "Unsaved changes." : "")}
      </p>
      <div className="flex w-full items-center gap-1 lg:w-auto">
        <Button asChild size="sm" variant="ghost" className="max-lg:h-10 max-lg:flex-1">
          <Link href={scopedHref(scope, "/models/configuration")}>
            Review
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <Button size="sm" variant="ghost" className="max-lg:h-10 max-lg:flex-1" disabled={!chain.dirty || chain.saving} onClick={chain.onDiscard}>
          Discard
        </Button>
        <Button size="sm" className="max-lg:h-10 max-lg:flex-1" disabled={!chain.dirty || chain.saving} onClick={chain.onSave}>
          {chain.saving ? "Saving..." : "Save chain"}
        </Button>
      </div>
    </div>
  );
}
