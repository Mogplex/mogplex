"use client";

import type { AIModel } from "@/lib/types";
import {
  MAX_AGENT_DESCRIPTION_LENGTH,
  MAX_AGENT_NAME_LENGTH,
  MAX_AGENT_SYSTEM_PROMPT_LENGTH,
} from "@/lib/agents/validation";
import { NavArrowDown } from "iconoir-react";
import { Field } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AgentDraftAssist } from "@/components/agent-draft-assist";
import { AgentAttachmentsFields } from "./agent-attachments-fields";
import type { AgentCategoryRow } from "@/lib/types";

export type CategoryEntry = [
  string,
  { label: string; slug: string; isCustom: boolean },
];

const NEW_CATEGORY_SENTINEL = "__new_category__";

// 960px, centred over the content pane: beside the 64px rail that
// dashboard.css forces from 1024 to 1279px, then beside the 244px sidebar
// (or the 64px one the user collapsed to). The kit makes it a full-screen
// sheet below 1024px.
const DIALOG_CLASS =
  "sm:w-[calc(100%-48px)] sm:max-w-[960px] sm:max-h-[calc(100dvh-48px)] lg:left-[calc(50%+32px)] lg:w-[min(960px,calc(100%-112px))] xl:left-[calc(50%+122px)] xl:w-[min(960px,calc(100%-292px))] [:root:has(.app-sidebar[data-compact=true])_&]:xl:left-[calc(50%+32px)] [:root:has(.app-sidebar[data-compact=true])_&]:xl:w-[min(960px,calc(100%-112px))]";

const SELECT_CLASS =
  "h-10 w-full appearance-none truncate rounded-lg border-0 bg-input pr-8 pl-2.5 text-sm text-foreground shadow-[inset_0_0_0_1px_var(--line)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring lg:h-8";

export function AgentEditDialog({
  isOpen,
  isCreating,
  editName,
  setEditName,
  editDescription,
  setEditDescription,
  editPrompt,
  setEditPrompt,
  editCategory,
  setEditCategory,
  saving,
  saveError,
  setSaveError,
  enabledModels,
  modelCatalog,
  defaultModelId,
  builtInCategoryEntries,
  customCategories,
  onClose,
  onSave,
  onOpenNewCategory,
  skillIds,
  setSkillIds,
  ruleIds,
  setRuleIds,
  shared,
  setShared,
  canShare,
  canEditSharing,
}: {
  isOpen: boolean;
  isCreating: boolean;
  editName: string;
  setEditName: (v: string) => void;
  editDescription: string;
  setEditDescription: (v: string) => void;
  editPrompt: string;
  setEditPrompt: (v: string) => void;
  editCategory: string;
  setEditCategory: (v: string) => void;
  saving: boolean;
  saveError: string | null;
  setSaveError: (v: string | null) => void;
  enabledModels: AIModel[];
  modelCatalog: AIModel[];
  defaultModelId: string | null;
  builtInCategoryEntries: CategoryEntry[];
  customCategories: AgentCategoryRow[];
  onClose: () => void;
  onSave: () => void;
  onOpenNewCategory: () => void;
  skillIds: string[];
  setSkillIds: (ids: string[]) => void;
  ruleIds: string[];
  setRuleIds: (ids: string[]) => void;
  shared: boolean;
  setShared: (shared: boolean) => void;
  canShare: boolean;
  canEditSharing: boolean;
}) {
  const promptLength = editPrompt.length.toLocaleString("en-US");
  const promptLimit = MAX_AGENT_SYSTEM_PROMPT_LENGTH.toLocaleString("en-US");
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={DIALOG_CLASS}
        data-testid="agent-edit-dialog"
        onOpenAutoFocus={(event) => {
          // Start on Name, not the close button or the AI request; on a
          // phone start on the sheet itself so no keyboard rises.
          event.preventDefault();
          const phone = window.matchMedia("(width < 64rem)").matches;
          const target = phone
            ? (event.currentTarget as HTMLElement | null)
            : document.getElementById("agent-name-input");
          target?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{isCreating ? "New agent" : "Edit agent"}</DialogTitle>
          <DialogDescription className="text-sm text-[var(--text-3)] max-lg:sr-only">
            {isCreating
              ? "Create a custom agent with one of your enabled models."
              : "Update the agent identity, category, and system prompt in one place."}
          </DialogDescription>
        </DialogHeader>
          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-6">
            <div className="flex min-w-0 flex-col gap-3">
              <Field label="Name">
                <Input
                  id="agent-name-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={MAX_AGENT_NAME_LENGTH}
                />
              </Field>
              <Field label="Description">
                <Input
                  id="agent-description-input"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={MAX_AGENT_DESCRIPTION_LENGTH}
                  className="text-ellipsis"
                />
              </Field>
              <div className="app-field">
                <label htmlFor="agent-category-select" className="app-field-label">Category</label>
                <span className="relative block">
                  <select
                    id="agent-category-select"
                    aria-label="Category"
                    value={editCategory}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === NEW_CATEGORY_SENTINEL) {
                        onOpenNewCategory();
                        return;
                      }
                      setEditCategory(next);
                    }}
                    className={SELECT_CLASS}
                  >
                    <option value="" disabled>
                      Select a category
                    </option>
                    <optgroup label="Built-in">
                      {builtInCategoryEntries.map(([slug, { label }]) => (
                        <option key={slug} value={slug}>
                          {label}
                        </option>
                      ))}
                    </optgroup>
                    {customCategories.length > 0 && (
                      <optgroup label="Your categories">
                        {customCategories.map((c) => (
                          <option key={c.id} value={c.slug}>
                            {c.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value={NEW_CATEGORY_SENTINEL}>New category…</option>
                  </select>
                  <NavArrowDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-3 -translate-y-1/2 text-[var(--text-3)]" />
                </span>
              </div>
              <div className="app-field">
                <span className="app-field-label">Model</span>
                <p className="app-field-help m-0">
                  Set per step in the automation that uses this agent, not here.
                  The same agent can run on a different model in each automation.
                </p>
              </div>
              <AgentAttachmentsFields
                skillIds={skillIds}
                setSkillIds={setSkillIds}
                ruleIds={ruleIds}
                setRuleIds={setRuleIds}
                shared={shared}
                setShared={setShared}
                canShare={canShare}
                canEditSharing={canEditSharing}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <AgentDraftAssist
                mode={isCreating ? "create" : "edit"}
                enabledModels={enabledModels}
                modelCatalog={modelCatalog}
                defaultModelId={defaultModelId}
                currentDraft={{
                  name: editName,
                  description: editDescription,
                  category: editCategory || null,
                  system_prompt: editPrompt,
                }}
                onApplyDraft={(draft) => {
                  setEditName(draft.name);
                  setEditDescription(draft.description);
                  setEditCategory(draft.category);
                  setEditPrompt(draft.system_prompt);
                  setSaveError(null);
                }}
              />
              <div className="app-field flex-1">
                <label htmlFor="agent-system-prompt-input" className="app-field-label flex items-baseline">
                  System prompt
                  <span className="ml-auto text-xs font-normal text-[var(--text-4)] tabular-nums" data-testid="agent-prompt-count">
                    {promptLength} / {promptLimit}
                  </span>
                </label>
                <Textarea
                  id="agent-system-prompt-input"
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  maxLength={MAX_AGENT_SYSTEM_PROMPT_LENGTH}
                  className="min-h-[240px] flex-1 resize-y bg-[var(--app-main)] px-3 py-2.5 font-mono text-xs leading-[1.6] text-[var(--text-2)] [field-sizing:fixed] lg:min-h-[360px]"
                />
              </div>
            </div>
          </div>
          {saveError && (
            <p role="alert" className="m-0 text-sm text-destructive">{saveError}</p>
          )}
        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={onSave}
            disabled={saving || !editName.trim() || !editCategory}
          >
            {saving
              ? isCreating
                ? "Creating…"
                : "Saving…"
              : isCreating
                ? "Create agent"
                : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
