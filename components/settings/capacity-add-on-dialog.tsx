"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "iconoir-react";
import { fetchWithActiveTeam } from "@/components/active-scope-provider";
import { SettingsDl, SettingsDlItem, SettingsNote } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CapacityAddOn } from "@/lib/billing/capacity-catalog";
import type { CapacityChangeAction } from "@/lib/billing/capacity-change-contract";
import type { CapacityChangePreview } from "@/lib/billing/capacity-stripe-changes";
import { formatDate, formatUsd } from "./capacity-billing-format";

type CapacityAddOnDialogProps = {
  addOn: CapacityAddOn | null;
  currentQuantity: number;
  open: boolean;
  allowIncrease?: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => Promise<unknown>;
};

function actionFor(current: number, target: number): CapacityChangeAction | null {
  if (target > current) return "increase";
  if (target === 0 && current > 0) return "cancel";
  if (target < current) return "decrease";
  return null;
}

/** A money delta with its sign, so a decrease reads as one. */
function formatSignedUsd(cents: number): string {
  if (cents === 0) return formatUsd(0);
  return `${cents > 0 ? "+" : "−"}${formatUsd(Math.abs(cents))}`;
}

/**
 * Two steps on purpose: pick a quantity, then review the price and the
 * effective date the server quotes before confirming.
 */
export function CapacityAddOnDialog({
  addOn,
  currentQuantity,
  open,
  allowIncrease = true,
  onOpenChange,
  onChanged,
}: CapacityAddOnDialogProps) {
  const [quantity, setQuantity] = useState(currentQuantity);
  const [preview, setPreview] = useState<CapacityChangePreview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogSessionRef = useRef({ open: false, lookupKey: null as string | null });
  const attemptIdRef = useRef<string | null>(null);

  useEffect(() => {
    const lookupKey = addOn?.lookupKey ?? null;
    const priorSession = dialogSessionRef.current;
    const startsNewSession =
      open && (!priorSession.open || priorSession.lookupKey !== lookupKey);
    dialogSessionRef.current = { open, lookupKey };
    if (!startsNewSession) return;
    setQuantity(currentQuantity);
    setPreview(null);
    setError(null);
    attemptIdRef.current = null;
  }, [currentQuantity, open, addOn?.lookupKey]);

  const action = actionFor(currentQuantity, quantity);

  async function reviewChange() {
    if (!addOn || !action) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetchWithActiveTeam("/api/billing/capacity/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookupKey: addOn.lookupKey,
          quantity,
          effectiveAction: action,
        }),
      });
      const payload = (await response.json()) as CapacityChangePreview & {
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error ?? "Preview unavailable");
      attemptIdRef.current = null;
      setPreview(payload);
    } catch (previewError) {
      setError(
        previewError instanceof Error ? previewError.message : "Preview unavailable"
      );
    } finally {
      setPending(false);
    }
  }

  async function confirmChange() {
    if (!preview) return;
    setPending(true);
    setError(null);
    try {
      const attemptId = attemptIdRef.current ?? crypto.randomUUID();
      attemptIdRef.current = attemptId;
      const endpoint =
        preview.action === "increase"
          ? "/api/billing/capacity/checkout"
          : "/api/billing/capacity/schedule";
      const response = await fetchWithActiveTeam(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewToken: preview.previewToken,
          attemptId,
        }),
      });
      const payload = (await response.json()) as {
        paymentUrl?: string | null;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error ?? "Change not submitted");
      if (payload.paymentUrl) {
        window.location.assign(payload.paymentUrl);
        return;
      }
      await onChanged();
      attemptIdRef.current = null;
      setPending(false);
      onOpenChange(false);
    } catch (confirmError) {
      setError(
        confirmError instanceof Error ? confirmError.message : "Change not submitted"
      );
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{addOn ? `Manage ${addOn.name}` : "Manage capacity"}</DialogTitle>
          <DialogDescription>
            Review the price and effective date before you confirm.
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="app-set-card">
            <div className="app-set-row">
              <span className="app-set-row-main">
                <span className="app-set-row-label">Quantity</span>
                <span className="app-set-row-desc">
                  {allowIncrease && addOn
                    ? `Current quantity: ${currentQuantity} · ${formatUsd(addOn.amountCents)} per quantity each month`
                    : `Current quantity: ${currentQuantity}`}
                </span>
              </span>
              <span className="app-set-row-end">
                <Button
                  aria-label="Decrease quantity"
                  disabled={quantity === 0 || pending}
                  onClick={() => setQuantity((value) => Math.max(0, value - 1))}
                  size="icon-sm"
                  className="max-lg:size-10"
                  type="button"
                  variant="secondary"
                >
                  <Minus aria-hidden="true" />
                </Button>
                <output className="w-8 text-center text-sm font-medium tabular-nums">
                  {quantity}
                </output>
                <Button
                  aria-label="Increase quantity"
                  disabled={pending || (!allowIncrease && quantity >= currentQuantity)}
                  onClick={() => setQuantity((value) => value + 1)}
                  size="icon-sm"
                  className="max-lg:size-10"
                  type="button"
                  variant="secondary"
                >
                  <Plus aria-hidden="true" />
                </Button>
              </span>
            </div>
            {!allowIncrease ? (
              <SettingsNote lead={<SettingsStatus tone="neutral" />}>
                Extra parallel agent runs are not available for this account. You
                can keep or reduce your current quantity.
              </SettingsNote>
            ) : null}
          </div>
        ) : (
          <div className="app-set-card">
            <SettingsDl className="[&>dd]:text-[var(--text-1)] [&>dd]:tabular-nums">
              <SettingsDlItem term="Capacity">
                {preview.currentAllowance} to {preview.resultingAllowance}
              </SettingsDlItem>
              <SettingsDlItem term="Monthly change">
                {formatSignedUsd(preview.recurringChangeCents)}
              </SettingsDlItem>
              <SettingsDlItem term="New monthly total">
                {formatUsd(preview.resultingRecurringAmountCents)}
              </SettingsDlItem>
              <SettingsDlItem term="Due today">
                {formatUsd(preview.amountDueNowCents)}
              </SettingsDlItem>
              <SettingsDlItem term="Effective">
                {formatDate(preview.effectiveAt)}
                <span className="app-set-row-desc block">
                  {preview.effectiveTiming === "after_payment"
                    ? "After payment"
                    : "At period end"}
                </span>
              </SettingsDlItem>
            </SettingsDl>
          </div>
        )}

        {error ? (
          <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />}>
            {error}
          </SettingsNote>
        ) : null}

        <DialogFooter>
          {preview ? (
            <Button
              disabled={pending}
              size="sm"
              onClick={() => {
                attemptIdRef.current = null;
                setPreview(null);
              }}
              variant="ghost"
            >
              Back
            </Button>
          ) : (
            // A plain button: DialogClose's data-slot would replace the
            // button's, and the kit footer sizes buttons by that slot.
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
          )}
          <Button
            size="sm"
            disabled={pending || (!preview && !action)}
            onClick={preview ? confirmChange : reviewChange}
          >
            {pending ? "Working…" : preview ? "Confirm change" : "Review change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
