"use client";

import { Switch } from "@/components/ui/switch";
import { useNewModels } from "@/hooks/use-new-models";

/**
 * Settings → Models switches for models the gateway adds: whether they arrive
 * enabled, and whether the "new models are ready" popup announces them. The
 * popup only lists auto-enabled models, so announcing waits on auto-enable.
 */
export function NewModelsPolicy() {
  const { autoEnable, announce, setAutoEnable, setAnnounce } = useNewModels();

  return (
    <>
      <label
        htmlFor="models-auto-enable"
        className="mt-4 flex items-start justify-between gap-4 text-sm text-foreground"
      >
        <span>
          <span className="block">Automatically enable new models</span>
          <span className="ui-section-caption block">
            Models the gateway adds become available without a manual toggle.
          </span>
        </span>
        <Switch
          id="models-auto-enable"
          data-testid="models-auto-enable-toggle"
          checked={autoEnable}
          onCheckedChange={(checked) => void setAutoEnable(checked)}
        />
      </label>
      <label
        htmlFor="models-announce"
        className="mt-4 flex items-start justify-between gap-4 text-sm text-foreground"
      >
        <span>
          <span className="block">Announce new models</span>
          <span className="ui-section-caption block">
            Show a notice listing newly enabled models. Models added while this
            is off are not announced later.
          </span>
        </span>
        <Switch
          id="models-announce"
          data-testid="models-announce-toggle"
          checked={announce}
          disabled={!autoEnable}
          onCheckedChange={(checked) => void setAnnounce(checked)}
        />
      </label>
    </>
  );
}
