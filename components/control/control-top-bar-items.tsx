"use client";

import {
  Archive,
  Copy,
  Download,
  EditPencil,
  Eye,
  Github,
  Link,
  Terminal,
} from "iconoir-react";
import { DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { copyText } from "@/lib/clipboard";
import { SEPARATOR_CLASS, TopBarMenuItem as Item } from "./control-top-bar-menu";

/** The "Open" rows: the sandbox preview, its terminal and the repository. */
export function OpenMenuItems({ previewUrl, repoFullName, onOpenPreview, onOpenTerminal }: {
  previewUrl: string | null;
  repoFullName: string | null;
  onOpenPreview: () => void;
  onOpenTerminal: () => void;
}) {
  return (
    <>
    {previewUrl ? (
      <Item
        icon={Eye}
        title={previewUrl}
        onSelect={onOpenPreview}
      >
        Open sandbox preview
      </Item>
    ) : null}
    <Item icon={Terminal} onSelect={onOpenTerminal}>
      Terminal
    </Item>
    {repoFullName ? (
      <>
        <Item
          icon={Github}
          onSelect={() =>
            window.open(
              `https://github.com/${repoFullName}`,
              "_blank",
              "noreferrer"
            )
          }
        >
          View on GitHub
        </Item>
        <Item
          icon={Copy}
          onSelect={() => {
            void copyText(
              `git clone https://github.com/${repoFullName}.git`
            ).then((copied) => {
              if (copied) return;
              toast({
                title: "Copy failed",
                description: "Your browser blocked clipboard access.",
                variant: "destructive",
              });
            });
          }}
        >
          Copy clone command
        </Item>
      </>
    ) : null}
    </>
  );
}

export type SessionMenuItemsProps = {
  hasSession: boolean;
  onRename: () => void;
  onCopyLink: () => void;
  onExportTranscript: () => void;
  onArchive: () => void;
};

/** Rename, link, export and archive for the selected session. */
export function SessionMenuItems({ hasSession, onRename, onCopyLink, onExportTranscript, onArchive }: SessionMenuItemsProps) {
  return (
    <>
    <Item
      icon={EditPencil}
      disabled={!hasSession}
      title={hasSession ? undefined : "Select a session first"}
      onSelect={onRename}
    >
      Rename session
    </Item>
    <Item
      icon={Link}
      disabled={!hasSession}
      title={hasSession ? undefined : "Select a session first"}
      onSelect={onCopyLink}
    >
      Copy link
    </Item>
    <Item
      icon={Download}
      disabled={!hasSession}
      title={hasSession ? undefined : "Select a session first"}
      onSelect={onExportTranscript}
    >
      Export transcript
    </Item>
    <DropdownMenuSeparator className={SEPARATOR_CLASS} />
    <Item
      icon={Archive}
      disabled={!hasSession}
      title={hasSession ? undefined : "Select a session first"}
      onSelect={onArchive}
    >
      Archive
    </Item>
    </>
  );
}
