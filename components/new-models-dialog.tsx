"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useNewModels } from "@/hooks/use-new-models";

/**
 * Announces models the gateway auto-enabled: one row per model, then
 * Don't show again, Stop auto-adding and Got it. Opens on its own, so focus
 * lands on the container rather than the first button.
 */
export function NewModelsDialog() {
  const { newModels, autoEnable, dismiss, disable, hide } = useNewModels();
  const [busy, setBusy] = useState(false);

  const open = autoEnable && newModels.length > 0;
  const count = newModels.length;

  async function handle(action: "dismiss" | "disable" | "hide") {
    setBusy(true);
    try {
      await { dismiss, disable, hide }[action]();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) void handle("dismiss");
      }}
    >
      {/* The dialog opens on its own, not from a click, so focus lands on the
          container instead of the first button: nothing looks focused on
          first paint, and Tab still reaches every button with its ring. */}
      <DialogContent
        className="outline-none sm:max-w-[480px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {count === 1
              ? "A new model is ready to use"
              : `${count} new models are ready to use`}
          </DialogTitle>
          <DialogDescription>
            We automatically enabled{" "}
            {count === 1 ? "this model" : "these models"} for you. You can
            disable {count === 1 ? "it" : "any of them"} anytime in the{" "}
            <span className="font-medium text-[var(--text-1)]">Models catalog</span>.
          </DialogDescription>
        </DialogHeader>

        <ul className="-mx-2 my-0 max-h-[272px] list-none overflow-auto p-0">
          {newModels.map((model) => (
            <li key={model.id} className="app-list-row app-list-row--tall px-2 hover:bg-transparent">
              <span className="app-list-row-main">
                <span className="app-list-row-title">{model.name}</span>
                <span className="app-list-row-sub">{model.provider}</span>
              </span>
            </li>
          ))}
        </ul>

        <DialogFooter className="gap-2 sm:items-center sm:justify-between">
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void handle("hide")}
            className="text-[var(--text-3)] sm:-ml-2"
          >
            Don&apos;t show again
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void handle("disable")}
              className="text-[var(--text-3)]"
            >
              Stop auto-adding new models
            </Button>
            <Button disabled={busy} onClick={() => void handle("dismiss")}>
              Got it
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
