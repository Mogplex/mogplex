"use client";

import { Switch } from "@/components/ui/switch";
import { useNewModels } from "@/hooks/use-new-models";

const ROW_CLASS =
  "flex items-start justify-between gap-4 px-4 py-3 text-sm text-[var(--text-1)] [&+&]:border-t [&+&]:border-[var(--line)]";

/**
 * Catalog policy switches for models the gateway adds: whether they arrive
 * enabled, and whether the "new models are ready" popup announces them. The
 * popup only lists auto-enabled models, so announcing waits on auto-enable.
 */
export function NewModelsPolicy() {
  const { autoEnable, announce, setAutoEnable, setAnnounce } = useNewModels();

  return (
    <>
      <label htmlFor="models-auto-enable" className={ROW_CLASS}>
        <span>
          <span className="block font-medium">Automatically enable new models</span>
          <span className="app-meta mt-0.5 block">
            Models the gateway adds become available without a manual toggle.
          </span>
        </span>
        <Switch
          id="models-auto-enable"
          data-testid="models-auto-enable-toggle"
          className="mt-0.5"
          checked={autoEnable}
          onCheckedChange={(checked) => void setAutoEnable(checked)}
        />
      </label>
      <label htmlFor="models-announce" className={ROW_CLASS}>
        <span>
          <span className="block font-medium">Announce new models</span>
          <span className="app-meta mt-0.5 block">
            Show a notice listing newly enabled models. Models added while this
            is off are not announced later.
          </span>
        </span>
        <Switch
          id="models-announce"
          data-testid="models-announce-toggle"
          className="mt-0.5"
          checked={announce}
          disabled={!autoEnable}
          onCheckedChange={(checked) => void setAnnounce(checked)}
        />
      </label>
    </>
  );
}
