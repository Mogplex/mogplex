"use client";

import { CursorPointer, OpenNewWindow, Refresh } from "iconoir-react";
import { Button } from "@/components/ui/button";
import type { PreviewOverlayStatus } from "@/lib/sandbox/preview-overlay-status";
import type { PreviewPaneTab } from "@/hooks/use-split-panes";
import { formatPreviewToolbarStatus } from "./utils";
import "./preview-chrome.css";

export type PreviewDevice = "desktop" | "tablet" | "phone";
const DEVICES: Array<{ id: PreviewDevice; label: string }> = [
  { id: "desktop", label: "Desktop" },
  { id: "tablet", label: "Tablet" },
  { id: "phone", label: "Phone" },
];

/** Head row: Preview / Code / Health tabs, and the device toggle on Preview. */
export function PreviewHead({ tabs, activeTab, onTabChange, device, onDeviceChange, children }: {
  tabs: Array<{ id: PreviewPaneTab; label: string }>;
  activeTab: PreviewPaneTab;
  onTabChange: (tab: PreviewPaneTab) => void;
  device: PreviewDevice;
  onDeviceChange: (device: PreviewDevice) => void;
  /** Extra controls for the Code tab (file name, pop out). */
  children?: React.ReactNode;
}) {
  return <div className="preview-head">
    <div className="preview-tabs">
      {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => onTabChange(tab.id)} className="preview-tab">{tab.label}</button>)}
    </div>
    <span className="preview-spacer" />
    {children}
    {activeTab === "preview" ? <div className="app-segmented preview-devices" role="group" aria-label="Device">
      {DEVICES.map(item => <button key={item.id} type="button" className="app-seg" aria-pressed={device === item.id} onClick={() => onDeviceChange(item.id)}>{item.label}</button>)}
    </div> : null}
  </div>;
}

/** URL row: reload, the address (or the sandbox state), open in a new tab. */
export function PreviewUrlRow({ isRunning, previewUrl, overlayStatus, onRefresh }: {
  isRunning: boolean;
  previewUrl?: string;
  overlayStatus: PreviewOverlayStatus;
  onRefresh: () => void;
}) {
  const live = isRunning && previewUrl;
  return <div className="preview-url-row">
    <button type="button" aria-label="Reload preview" title="Reload preview" onClick={onRefresh} disabled={!isRunning} className="control-icon-btn preview-icon-btn"><Refresh className="size-4" aria-hidden="true" /></button>
    <input readOnly aria-label="Preview address" value={live ? previewUrl.replace(/^https?:\/\//, "") : formatPreviewToolbarStatus(overlayStatus)} title={previewUrl} className="preview-url" />
    {previewUrl ? <a href={previewUrl} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab" title="Open in a new tab" aria-disabled={!isRunning || undefined} className="control-icon-btn preview-icon-btn" data-disabled={!isRunning || undefined}><OpenNewWindow className="size-4" aria-hidden="true" /></a> : null}
  </div>;
}

/** Footer: Grab on the left; Pause or Resume and Stop on the right. */
export function PreviewFooter({ isRunning, isPaused, persistent, grabMode, onPause, onResume, onStop, onToggleGrab }: {
  isRunning: boolean;
  isPaused: boolean;
  persistent: boolean;
  grabMode: boolean;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onStop: () => Promise<void>;
  onToggleGrab: () => void;
}) {
  return <div className="preview-footer">
    <Button type="button" variant="ghost" size="sm" data-testid="preview-grab-button" aria-pressed={grabMode} disabled={!isRunning} onClick={onToggleGrab} title="Grab region to send feedback to agent" className="preview-foot-btn">
      <CursorPointer aria-hidden="true" />Grab
    </Button>
    {persistent ? <span data-testid="preview-persistent-badge" className="preview-badge" title="Pause saves this development environment so you can resume it later.">Persistent</span> : null}
    <span className="preview-spacer" />
    {isRunning ? <Button type="button" variant="ghost" size="sm" data-testid="preview-pause-button" onClick={() => void onPause()} className="preview-foot-btn"
      title={persistent ? "Pause sandbox — state is auto-saved; Resume picks up where you left off" : "Pause sandbox — snapshot state and stop the VM"}>Pause</Button> : null}
    {isPaused ? <Button type="button" variant="ghost" size="sm" data-testid="preview-resume-button" onClick={() => void onResume()} title="Resume sandbox from saved snapshot" className="preview-foot-btn">Resume</Button> : null}
    {isRunning || isPaused ? <Button type="button" variant="ghost" size="sm" data-testid="preview-stop-button" onClick={() => void onStop()} title="Stop sandbox — destroy the VM (state not preserved)" className="preview-foot-btn">Stop</Button> : null}
  </div>;
}
