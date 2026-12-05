"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  isApiKeyAccess,
  type ApiKeyAccess,
} from "@/lib/mogplex-api/key-access";

export type ApiKeyAccessOption = {
  value: ApiKeyAccess;
  label: string;
  description: string;
};

/** The two choices for one key, as its owner sees them. */
export const KEY_ACCESS_OPTIONS: readonly ApiKeyAccessOption[] = [
  {
    value: "full",
    label: "Full access",
    description:
      "Starts runs and sandboxes, edits automations, and changes settings, as its scopes allow. Use it for the CLI, MCP clients, and CI that you control.",
  },
  {
    value: "automations",
    label: "Automations only",
    description:
      "Reads, and starts work only by triggering an automation that has an API trigger. Use it for servers and integrations.",
  },
];

export const KEY_ACCESS_LABELS: Record<ApiKeyAccess, string> = {
  full: "Full access",
  automations: "Automations only",
};

type ApiKeyAccessOptionsProps = {
  /** Prefixes the radio ids so two groups on one page stay distinct. */
  idPrefix: string;
  label: string;
  options: readonly ApiKeyAccessOption[];
  value: ApiKeyAccess;
  onChange: (value: ApiKeyAccess) => void;
  disabled?: boolean;
};

/**
 * A labelled radio group of choice rows in a flush card: a 14px radio, the
 * choice and one line of explanation.
 */
export function ApiKeyAccessOptions({
  idPrefix,
  label,
  options,
  value,
  onChange,
  disabled = false,
}: ApiKeyAccessOptionsProps) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (isApiKeyAccess(next)) onChange(next);
      }}
      className="app-set-card gap-0"
    >
      {options.map((option) => {
        const id = `${idPrefix}-${option.value}`;
        return (
          <label key={option.value} htmlFor={id} className="app-set-choice">
            <RadioGroupItem
              id={id}
              value={option.value}
              className="mt-[3px] size-3.5 border-[var(--text-4)] shadow-none data-[state=checked]:border-[4px] data-[state=checked]:border-[var(--text-1)] [&_[data-slot=radio-group-indicator]]:hidden"
            />
            <span className="app-set-row-main">
              <span className="app-set-row-label">{option.label}</span>
              <span className="app-set-row-desc">{option.description}</span>
            </span>
          </label>
        );
      })}
    </RadioGroup>
  );
}
