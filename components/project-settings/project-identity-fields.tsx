"use client";

import { useId, useState } from "react";
import { ProjectMark } from "@/components/project-mark";
import { useActiveTeamId } from "@/hooks/use-active-team";
import { getActiveTeamRequestHeaders } from "@/lib/active-team-request";
import { projectColorClass } from "@/lib/control/session-groups";
import { PROJECT_ACCENT_COLORS, accentColorCss } from "@/lib/projects/identity";
import { cn } from "@/lib/utils";

const SWATCH =
  "size-6 shrink-0 cursor-pointer appearance-none rounded-full ring-offset-2 ring-offset-background transition-shadow checked:ring-2 checked:ring-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

// A slash through the hashed colour: "no colour chosen, use the default".
const AUTO_SLASH =
  "bg-[linear-gradient(135deg,transparent_44%,var(--background)_44%,var(--background)_56%,transparent_56%)]";

const titleCase = (value: string) => value[0].toUpperCase() + value.slice(1);

/**
 * Colour and icon for one project. "Auto" keeps the hashed palette colour;
 * "Use favicon" asks the server for the homepage favicon (or the owner's
 * avatar) and fills the URL field, which saves with the rest of the form.
 */
export function ProjectIdentityFields({
  repoId,
  repoName,
  accentColor,
  iconUrl,
  onAccentColorChange,
  onIconUrlChange,
}: {
  repoId: string;
  repoName: string;
  accentColor: string | null;
  iconUrl: string;
  onAccentColorChange: (color: string | null) => void;
  onIconUrlChange: (url: string) => void;
}) {
  const activeTeamId = useActiveTeamId();
  const fieldId = useId();
  const [resolving, setResolving] = useState(false);
  const [iconError, setIconError] = useState<string | null>(null);
  const autoClass = projectColorClass(repoName);
  const palette: readonly string[] = PROJECT_ACCENT_COLORS;
  // A colour saved outside the palette (via the API) stays selectable.
  const custom = accentColor && !palette.includes(accentColor) ? accentColor : null;

  const applyFavicon = async () => {
    setIconError(null);
    setResolving(true);
    try {
      const res = await fetch(`/api/repos/${repoId}/favicon`, {
        headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
      });
      const data = (await res.json().catch(() => null)) as { url?: unknown } | null;
      if (!res.ok || typeof data?.url !== "string") throw new Error();
      onIconUrlChange(data.url);
    } catch {
      setIconError("Could not find a favicon. Paste an icon URL instead.");
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="ui-label" id={`${fieldId}-colour`}>Project colour</div>
        <div role="radiogroup" aria-labelledby={`${fieldId}-colour`} className="flex flex-wrap items-center gap-2.5 py-1">
          <input type="radio" name={`${fieldId}-colour-choice`} aria-label="Auto" title="Auto"
            checked={accentColor === null} onChange={() => onAccentColorChange(null)}
            className={cn(SWATCH, autoClass, AUTO_SLASH)} />
          {[...palette, ...(custom ? [custom] : [])].map((color) => (
            <input key={color} type="radio" name={`${fieldId}-colour-choice`}
              aria-label={color === custom ? `Custom ${color}` : titleCase(color)}
              title={color === custom ? color : titleCase(color)}
              checked={accentColor === color} onChange={() => onAccentColorChange(color)}
              className={SWATCH} style={{ backgroundColor: accentColorCss(color) ?? undefined }} />
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${fieldId}-icon`} className="ui-label block">Icon</label>
        <div className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted">
            <ProjectMark accentColor={accentColor} iconUrl={iconUrl.trim() || null} fallbackClass={autoClass} className="size-5" />
          </span>
          <input id={`${fieldId}-icon`} aria-label="Icon URL" value={iconUrl}
            onChange={(event) => onIconUrlChange(event.target.value)}
            className="border-border bg-input text-foreground min-w-0 flex-1 border px-2 py-1"
            placeholder="https://example.com/icon.png" inputMode="url" autoComplete="off" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void applyFavicon()} disabled={resolving}
            className="border-border text-foreground border px-2 py-0.5 text-[12px] disabled:opacity-50">
            {resolving ? "Finding favicon…" : "Use favicon"}
          </button>
          <button type="button" onClick={() => { setIconError(null); onIconUrlChange(""); }}
            disabled={!iconUrl} className="border-border text-foreground border px-2 py-0.5 text-[12px] disabled:opacity-50">
            Clear
          </button>
          <span className="text-muted-foreground text-[11px]">
            Defaults to the favicon of the homepage GitHub lists, or the owner&apos;s avatar. Clear keeps the colour dot.
          </span>
        </div>
        {iconError ? <p role="alert" className="text-destructive text-[11px]">{iconError}</p> : null}
      </div>
    </div>
  );
}
