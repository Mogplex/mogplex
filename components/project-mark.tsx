"use client";

import { useState } from "react";
import { useProjectIcon } from "@/hooks/use-project-icon";
import { accentColorCss } from "@/lib/projects/identity";
import type { Repo } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * A project's mark for one repo. A repo with no saved icon shows its colour
 * dot while its favicon resolves (once, then stored), and keeps the dot if
 * the lookup fails or the icon was cleared.
 */
export function RepoProjectMark({
  repo,
  fallbackClass,
  className,
}: {
  repo: Repo | null | undefined;
  fallbackClass?: string;
  className?: string;
}) {
  useProjectIcon(repo);
  return (
    <ProjectMark
      accentColor={repo?.accent_color}
      iconUrl={repo?.icon_url}
      fallbackClass={fallbackClass}
      className={className}
    />
  );
}

/**
 * The small marker beside a project's name: its icon when one is set (ringed
 * in the project colour), otherwise a dot in the project colour. Without a
 * saved colour the dot keeps the caller's hashed palette class.
 */
export function ProjectMark({
  accentColor,
  iconUrl,
  fallbackClass = "bg-project-neutral",
  className,
}: {
  accentColor?: string | null;
  iconUrl?: string | null;
  fallbackClass?: string;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const color = accentColorCss(accentColor);

  if (iconUrl && failedUrl !== iconUrl) {
    return (
      <img
        data-project-mark
        src={iconUrl}
        alt=""
        aria-hidden="true"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(iconUrl)}
        className={cn(
          "size-3.5 shrink-0 rounded-[3px] object-cover",
          color && "outline-[1.5px] outline-offset-1 outline-solid",
          className
        )}
        style={color ? { outlineColor: color } : undefined}
      />
    );
  }

  return (
    <span
      data-project-mark
      aria-hidden="true"
      className={cn("size-3.5 shrink-0 rounded-full", !color && fallbackClass, className)}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}
