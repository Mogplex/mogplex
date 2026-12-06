"use client"

import { useEffect, useMemo, useRef } from "react"
import { Button } from "@/components/ui/button"
import { usePhoneStatusBarOptOut, useShellChromeOverride } from "@/hooks/use-shell-chrome"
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

/**
 * The editor's header row on a phone (board option A): the version chip, the
 * save state and Canvas | Runs. Editing tools stay on larger screens. The
 * shell's top bar names the automation and carries Publish in its action
 * slot, and the status bar steps aside so the canvas gets the full height.
 */
export function PhoneEditorHeader({ headerRef, ...props }: EditorHeaderProps) {
  const { selectedFlow } = props
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  const label = props.primaryActionLabel
  // A replay or version diff shows something other than the draft, so
  // Publish waits.
  const disabled = publishBlocked(props) || Boolean(props.editingDisabled)
  // The chrome takes a stable element; the click reads the latest props.
  const publish = useMemo(
    () => (
      <Button type="button" size="sm" data-testid="flow-publish-button" disabled={disabled} onClick={() => runPrimaryAction(latest.current)}>
        {label}
      </Button>
    ),
    [disabled, label],
  )
  // The live draft name, as the desktop breadcrumb shows it.
  useShellChromeOverride(props.draftName || selectedFlow.name, publish)
  usePhoneStatusBarOptOut()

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
    </div>
  )
}
