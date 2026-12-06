"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useSandboxStore } from "@/hooks/use-sandbox";
import { resolveSandboxLaunchIntentFromUiState } from "@/lib/sandbox/launch-intent";
import { ensureSessionSandboxBinding } from "@/hooks/session-retarget";
import { useSandboxLaunchActions } from "@/components/sandbox-launch-provider";
import type { Repo } from "@/lib/types";
import type { PreviewPaneProps } from "./types";
import {
  PreviewFooter,
  PreviewHead,
  PreviewUrlRow,
  type PreviewDevice,
} from "./preview-chrome";
import { StatusOverlay } from "./status-overlay";
import { GrabOverlay } from "./grab-overlay";
import { FeedbackForm } from "./feedback-form";
import { usePreviewPane } from "./use-preview-pane";

const FileTreePane = dynamic(
  () => import("../file-tree-pane").then((m) => m.FileTreePane),
  { ssr: false }
);
const MonacoPane = dynamic(
  () => import("../monaco-pane").then((m) => m.MonacoPane),
  { ssr: false }
);
const SandboxHealthPanel = dynamic(
  () => import("../sandbox-health-panel").then((m) => m.SandboxHealthPanel),
  { ssr: false }
);

export function PreviewPane(props: PreviewPaneProps) {
  const {
    rootLabel,
    onActiveFileChange,
    onRetargetFilePath,
    onClearFilePath,
  } = props;

  const {
    activeFile,
    activeTab,
    refreshKey,
    grabMode,
    capturedRegion,
    previewUrl,
    sandboxId,
    sandboxRecordId,
    sandboxRecord,
    sandboxError,
    sandboxUiState,
    overlayStatus,
    isRunning,
    isPaused,
    showOverlay,
    startingStale,
    launchLogs,
    repoId,
    activeRepo,
    activeSessionId,
    handlePause,
    handleStop,
    handleResume,
    handleRestart,
    handleOverlayLaunch,
    handleStartFresh,
    handleCapture,
    handleCancelGrab,
    handleFeedbackSubmit,
    handlePopOut,
    handleTabChange,
    handleOpenObservability,
    handleReconcile,
    handleToggleGrab,
    handleRefresh,
    reconcileHealth,
  } = usePreviewPane(props);

  const { launchRepoSandbox } = useSandboxLaunchActions();
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const tabs = [
    { id: "preview" as const, label: "Preview" },
    ...(sandboxId && !props.hideCodeTab ? [{ id: "code" as const, label: "Code" }] : []),
    ...(sandboxRecordId ? [{ id: "health" as const, label: "Health" }] : []),
  ];
  const stopSandbox = useSandboxStore((s) => s.stop);

  const serving = Boolean(previewUrl) && overlayStatus !== "paused" && overlayStatus !== "stopped";
  return (
    <div className="preview-pane flex h-full flex-col">
      <PreviewHead
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        device={device}
        onDeviceChange={setDevice}
      >
        {activeTab === "code" && activeFile ? (
          <span className="text-muted-foreground max-w-[200px] truncate font-mono text-xs">
            {activeFile}
          </span>
        ) : null}
        {activeTab === "code" && props.onPopOut ? (
          <button
            type="button"
            onClick={handlePopOut}
            className="text-muted-foreground hover:text-foreground hover:bg-muted rounded px-1.5 py-0.5 text-xs transition-colors"
            title="Pop out into separate panes"
          >
            Pop out
          </button>
        ) : null}
      </PreviewHead>
      {activeTab === "preview" ? (
        <PreviewUrlRow
          isRunning={isRunning}
          previewUrl={previewUrl}
          overlayStatus={overlayStatus}
          onRefresh={handleRefresh}
        />
      ) : null}

      {/* Preview content */}
      {activeTab === "preview" && (
        <div className="preview-stage-shell">
        <div
          className="preview-frame"
          // The device cap applies to a serving preview; status and launch
          // overlays keep the full stage.
          data-device={serving ? device : undefined}
          data-testid="preview-stage"
        >
          {serving ? (
            <>
              <iframe
                key={refreshKey}
                src={previewUrl}
                className="bg-background h-full w-full border-0"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                title="Sandbox Preview"
                onLoad={
                  showOverlay
                    ? () => {
                        void reconcileHealth();
                      }
                    : undefined
                }
              />
              {showOverlay && (
                <div className="bg-background/80 absolute inset-0 z-10">
                  <StatusOverlay
                    status={overlayStatus}
                    error={sandboxError}
                    details={sandboxRecord}
                    workingBranch={sandboxRecord?.working_branch ?? null}
                    onLaunch={
                      activeRepo
                        ? () => handleOverlayLaunch("status_overlay")
                        : undefined
                    }
                    onStartFresh={activeRepo ? handleStartFresh : undefined}
                    onRestart={
                      repoId
                        ? () => {
                            void handleRestart();
                          }
                        : undefined
                    }
                    onRetryHealth={() => {
                      void reconcileHealth();
                    }}
                    onOpenHealth={() => handleTabChange("health")}
                    onResume={
                      sandboxRecordId && isPaused
                        ? () => {
                            void handleResume();
                          }
                        : undefined
                    }
                    startingStale={startingStale}
                    launchLogs={launchLogs}
                    repoId={repoId}
                  />
                </div>
              )}
              {grabMode && (
                <GrabOverlay
                  onCapture={handleCapture}
                  onCancel={handleCancelGrab}
                />
              )}
              {capturedRegion && (
                <FeedbackForm
                  region={capturedRegion}
                  onSubmit={handleFeedbackSubmit}
                  onCancel={handleCancelGrab}
                />
              )}
            </>
          ) : (
            <StatusOverlay
              status={overlayStatus}
              error={sandboxError}
              details={sandboxRecord}
              workingBranch={sandboxRecord?.working_branch ?? null}
              onLaunch={
                activeRepo
                  ? () => handleOverlayLaunch("empty_state")
                  : undefined
              }
              onStartFresh={activeRepo ? handleStartFresh : undefined}
              onRestart={
                repoId
                  ? () => {
                      void handleRestart();
                    }
                  : undefined
              }
              onRetryHealth={() => {
                void reconcileHealth();
              }}
              onOpenHealth={() => handleTabChange("health")}
              onResume={
                sandboxRecordId && isPaused
                  ? () => {
                      void handleResume();
                    }
                  : undefined
              }
              startingStale={startingStale}
              launchLogs={launchLogs}
              repoId={repoId}
            />
          )}
        </div>
        </div>
      )}
      {activeTab === "preview" ? (
        <PreviewFooter
          isRunning={isRunning}
          isPaused={isPaused}
          persistent={Boolean(sandboxRecord?.runtime_summary.persistent)}
          grabMode={grabMode}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onToggleGrab={handleToggleGrab}
        />
      ) : null}

      {/* Code content */}
      {activeTab === "code" && sandboxId && (
        <div className="flex flex-1 overflow-hidden">
          <div className="border-border w-48 shrink-0 overflow-hidden border-r">
            <FileTreePane
              sandboxId={sandboxId}
              rootLabel={rootLabel || "/"}
              activeFilePath={activeFile}
              onOpenFile={(filePath) => onActiveFileChange?.(filePath)}
              onRetargetFilePath={onRetargetFilePath}
              onClearFilePath={onClearFilePath}
            />
          </div>
          <div className="flex-1 overflow-hidden">
            {activeFile ? (
              <MonacoPane sandboxId={sandboxId} filePath={activeFile} />
            ) : (
              <div className="text-muted-foreground flex h-full items-center justify-center text-xs">
                Select a file to edit
              </div>
            )}
          </div>
        </div>
      )}

      {/* Health content */}
      {activeTab === "health" && activeRepo && (
        <div className="flex-1 overflow-auto">
          <SandboxHealthPanel
            repo={activeRepo as Repo}
            sandbox={sandboxRecord}
            onLaunch={async () => {
              if (activeRepo) {
                const outcome = await launchRepoSandbox(activeRepo, {
                  source: "preview_health_panel",
                  trigger: "launch_sandbox",
                  intent: resolveSandboxLaunchIntentFromUiState(
                    sandboxUiState,
                    sandboxRecordId
                  ),
                });
                if (outcome.status === "launched") {
                  ensureSessionSandboxBinding(
                    activeSessionId,
                    sandboxRecordId ?? null,
                    outcome.sandbox.id
                  );
                  props.onSandboxChange?.(outcome.sandbox.id);
                }
              }
            }}
            onStop={async () => {
              if (sandboxRecordId) await stopSandbox(sandboxRecordId);
            }}
            onRestart={async () => {
              await handleRestart();
            }}
            onReconcile={handleReconcile}
            onOpenObservability={handleOpenObservability}
          />
        </div>
      )}
    </div>
  );
}
