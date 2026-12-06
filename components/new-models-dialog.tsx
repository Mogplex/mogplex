"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { NewModelsList } from "@/components/new-models-list";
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
import { scopedHref } from "@/lib/scoped-href";

/**
 * Announces models the gateway auto-enabled: one row per model with its
 * provider, context and prices and an enabled switch, then Don't show again,
 * Stop auto-adding and Got it. Opens on its own, so focus
 * lands on the container rather than the first button.
 */
export function NewModelsDialog() {
  const { newModels, autoEnable, dismiss, disable, hide } = useNewModels();
  const [busy, setBusy] = useState(false);
  // Absent outside a [scope] route (and in unit tests); the link then reads
  // as plain text.
  const scope = useParams<{ scope?: string }>()?.scope;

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
            disable {count === 1 ? "it" : "any of them"} anytime in{" "}
            {scope ? (
              <Link
                href={scopedHref(scope, "/models/configuration")}
                className="font-medium text-[var(--text-1)] underline-offset-2 hover:underline"
                onClick={() => void handle("dismiss")}
              >
                Models → Configuration
              </Link>
            ) : (
              <span className="font-medium text-[var(--text-1)]">Models → Configuration</span>
            )}
            .
          </DialogDescription>
        </DialogHeader>

        <NewModelsList models={newModels} />

        {/* Desktop: Don't show again on the left, the two actions right. A
            phone stacks all three full width with Got it on top. */}
        <DialogFooter className="max-lg:flex-col-reverse max-lg:items-stretch max-lg:[&>[data-slot=button]]:w-full max-lg:[&>[data-slot=button]]:flex-none">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void handle("hide")}
            className="text-[var(--text-3)] lg:mr-auto lg:-ml-1"
          >
            Don&apos;t show again
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void handle("disable")}
          >
            Stop auto-adding new models
          </Button>
          <Button disabled={busy} onClick={() => void handle("dismiss")}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
