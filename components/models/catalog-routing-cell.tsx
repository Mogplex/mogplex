"use client";

import { MoreHoriz } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { StatusIcon } from "@/components/kit/status-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { addFallback, setChainPrimary, type ModelChain } from "@/components/library/model-chain";
import type { CatalogRow } from "@/lib/models/model-catalog-view";

/** `Primary`, `Fallback n`, or null for a model outside the chain. */
export function chainRole(chain: ModelChain, id: string) {
  if (chain.primary === id) return "Primary";
  const index = chain.fallbacks.indexOf(id);
  return index === -1 ? null : `Fallback ${index + 1}`;
}

/**
 * The routing cell of a catalog row. In the chain: the role chip, with the
 * dotted draft icon while the role is not saved yet. Otherwise, on hover from
 * 1024, `Add as fallback` plus a menu holding `Use as primary`; on phones the
 * menu alone carries both, so a card stays two lines.
 */
export function CatalogRoutingCell({
  model,
  chain,
  saved,
  disabled,
  fallbacksFull,
  onChainChange,
}: {
  model: CatalogRow;
  chain: ModelChain;
  saved?: ModelChain;
  disabled: boolean;
  fallbacksFull: boolean;
  onChainChange: (chain: ModelChain) => void;
}) {
  const role = chainRole(chain, model.id);
  if (role) {
    const draft = saved !== undefined && chainRole(saved, model.id) !== role;
    return (
      <Chip data-testid={`models-chain-role-${model.id}`} data-draft={draft ? "true" : undefined}>
        {draft ? <StatusIcon state="draft" className="size-3" /> : null}
        {role}
      </Chip>
    );
  }
  // A phone card keeps two lines; the state stays readable to assistive tech.
  if (!model.is_available) return <span className="max-lg:sr-only">Unavailable</span>;
  const canSelect = model.is_enabled && model.is_available && !disabled;
  const canFallback = canSelect && !model.id.startsWith("openrouter/") && !fallbacksFull;
  const addAsFallback = () => onChainChange(addFallback(chain, model.id));
  return (
    // The kit keeps .app-reveal visible on its own data-state; the menu trigger
    // carries it here, so keep the actions up while the menu is open.
    <span
      data-testid={`models-routing-actions-${model.id}`}
      className="app-reveal -ml-2.5 flex items-center has-[[data-state=open]]:opacity-100 max-lg:ml-auto">
      <Button
        size="sm"
        variant="ghost"
        className="max-lg:hidden"
        data-testid={`models-add-fallback-${model.id}`}
        disabled={!canFallback}
        onClick={addAsFallback}
      >
        Add as fallback
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-6 lg:-ml-1"
            aria-label={`Routing actions for ${model.name}`}
            data-testid={`models-row-menu-${model.id}`}
            disabled={!canSelect}
          >
            <MoreHoriz aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem data-testid={`models-set-default-${model.id}`} onSelect={() => onChainChange(setChainPrimary(chain, model.id))}>
            Use as primary
          </DropdownMenuItem>
          <DropdownMenuItem className="lg:hidden" data-testid={`models-menu-add-fallback-${model.id}`} disabled={!canFallback} onSelect={addAsFallback}>
            Add as fallback
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
