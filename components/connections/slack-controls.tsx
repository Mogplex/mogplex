"use client";

import { Field, SectionLabel } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { SlackInstallation } from "./slack/types";
import { useSlackPolicy } from "./slack/use-slack";

/** Repo agent runs switch, allowed user ids and the monthly run limit for one workspace. */
export function SlackControls({
  installation,
  onChanged,
}: {
  installation: SlackInstallation;
  onChanged: () => void;
}) {
  const policy = useSlackPolicy(installation, onChanged);
  const switchId = `slack-repo-agent-${installation.teamId}`;

  return (
    <div className="px-4 pb-3">
      <SectionLabel>Controls</SectionLabel>
      <label htmlFor={switchId} className="flex items-start justify-between gap-4 pb-3 text-sm text-[var(--text-1)]">
        <span>
          <span className="block font-medium">Repo agent runs</span>
          <span className="app-meta mt-0.5 block">Linked channels start a repo agent run instead of a chat reply.</span>
        </span>
        <Switch
          id={switchId}
          className="mt-0.5"
          checked={policy.repoAgentEnabled}
          onCheckedChange={policy.setRepoAgentEnabled}
        />
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
        <Field label="Allowed Slack user IDs" help="Blank lets anyone in the workspace start runs.">
          <input
            value={policy.allowedText}
            onChange={(event) => policy.setAllowedText(event.target.value)}
            placeholder="U12345, U67890"
            className="app-input w-full font-mono max-lg:h-10"
          />
        </Field>
        <Field label="Monthly limit" help="Repo runs">
          <input
            value={policy.monthlyLimit}
            onChange={(event) => policy.setMonthlyLimit(event.target.value)}
            inputMode="numeric"
            placeholder="Unlimited"
            className="app-input w-full max-lg:h-10"
          />
        </Field>
      </div>
      <div className="mt-3 flex justify-end">
        <Button variant="secondary" size="sm" disabled={policy.saving} onClick={() => void policy.save()}>
          {policy.saving ? "Saving…" : "Save controls"}
        </Button>
      </div>
    </div>
  );
}
