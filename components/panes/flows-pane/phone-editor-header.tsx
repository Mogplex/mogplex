"use client"

import { useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { automationLifecycle } from "@/lib/flows/automation-list"
import type { EditorHeaderProps } from "./editor-toolbar"
import { EditorSaveState, EditorVersionMenu } from "./editor-header-status"


/** Publishing waits while a publish or save is in flight, and on a live automation with nothing new. */
export function publishBlocked(props: Pick<EditorHeaderProps, "selectedFlow" | "publishing" | "saving" | "shouldPublishLatestDraft">) {
  return props.publishing || props.saving || (props.selectedFlow.status === "active" && !props.shouldPublishLatestDraft)
}

/** A live automation, or a draft with something new, publishes; otherwise the button turns it on. */
export function runPrimaryAction(props: Pick<EditorHeaderProps, "selectedFlow" | "shouldPublishLatestDraft" | "onPublish" | "onToggleStatus">) {
  if (props.selectedFlow.status === "active" || props.shouldPublishLatestDraft) props.onPublish()
  else props.onToggleStatus()
}

const subscribeNever = () => () => {}

/**
 * The phone shell's top bar, read when the header renders. The shell mounts
 * its chrome before any route, so it is there on the editor's first render.
 * Publish moves into the shell's action slot once kit ships one.
 */
function useChrome() {
  return useSyncExternalStore(
    subscribeNever,
    () => document.querySelector<HTMLElement>(".app-chrome"),
    () => null,
  )
}

/**
 * The editor's header row on a phone (board option A): the version chip, the
 * save state and Canvas | Runs. Editing tools stay on larger screens; Publish
 * moves into the top bar's action slot at its right edge.
 */
export function PhoneEditorHeader({ headerRef, ...props }: EditorHeaderProps) {
  const { selectedFlow } = props
  const chrome = useChrome()
  const publish = (
    <button
      type="button"
      data-testid="flow-publish-button"
      className="flows-chrome-publish"
      // A replay or version diff shows something other than the draft, so
      // Publish waits; the desktop header follows in the header batch.
      disabled={publishBlocked(props) || props.editingDisabled}
      onClick={() => runPrimaryAction(props)}
    >
      {props.primaryActionLabel}
    </button>
  )

  return (
    <div ref={headerRef} data-testid="flow-editor-header" className="flows-phone-header">
      <EditorVersionMenu
        versionNumber={selectedFlow.published_version?.version_number ?? null}
        lifecycle={automationLifecycle(selectedFlow)}
        hasUnpublishedChanges={props.hasUnpublishedChanges}
        content={props.versionMenu}
      />
      <EditorSaveState
        saveStatus={props.saveStatus}
        dirty={props.dirty}
        saving={props.saving}
        title={props.saveStatusTitle}
        announcement={props.saveStatusAnnouncement}
        primaryModifierLabel={props.primaryModifierLabel}
        onPersist={props.onPersist}
      />
      <span className="flex-1" />
      <div role="tablist" aria-label="Editor view" data-testid="flow-view-tabs" className="app-segmented flows-phone-tabs">
        {(["editor", "runs"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={props.activeFlowTab === tab}
            data-testid={tab === "runs" ? "flows-runs-tab" : "flows-canvas-tab"}
            onClick={() => props.onTabChange(tab)}
            className="app-seg"
          >
            {tab === "editor" ? "Canvas" : "Runs"}
            {tab === "runs" && props.runsCount > 0 ? <span className="flows-phone-count">{props.runsCount}</span> : null}
          </button>
        ))}
      </div>
      {chrome ? createPortal(publish, chrome) : null}
    </div>
  )
}
