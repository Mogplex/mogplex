"use client";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import type { UIMessage } from "ai";
import { type Mission, type ControlSeedData } from "@/lib/control/types";
import { NewMissionView } from "./new-mission-view";
import { usePendingInitialMessage } from "./use-pending-initial-message";
import { useParallelSessionLaunch, type NewSessionSendOptions } from "./parallel/use-parallel-launch";
import { LaneChip } from "./parallel/lane-chip";
import {
  CONTROL_VIEW_EVENT,
  approveMissionEvent,
} from "@/lib/control/utils";
import { resolveCommitPushBranch } from "@/lib/control/commit-push-branch";
import { resolveShellView } from "@/lib/control/shell-view";
import { ControlErrorBanner } from "./control-load-state";
import { useControlShareActions } from "./use-control-share-actions";
import { scopedHref } from "@/lib/scoped-href";
import { useSandboxStore, useSandboxSync } from "@/hooks/use-sandbox";
import { useRepos } from "@/hooks/use-repos";
import { SandboxLaunchProvider } from "@/components/sandbox-launch-provider";
import { useToolApprovalHandler } from "./use-tool-approval-handler";
import { buildCombinedTimeline } from "./build-combined-timeline";
import { ControlTopBar } from "./control-top-bar";
import { WorkspaceTabs, type ControlView } from "./workspace-tabs";
import { SandboxesPanel } from "./sandboxes-panel";
import { TimelineTrailing } from "./timeline-trailing";
import { TurnProgress } from "./turn-progress";
import { currentTurnMessages } from "@/lib/control/turn-progress";
import { Timeline } from "./timeline";
import { Composer } from "./composer";
import { TaskWorkspace } from "./task-workspace";
import { WorkspaceMotion } from "./workspace-motion";
import { useTaskTools } from "./use-task-tools";
import { SessionList } from "./session-list";
import { ControlProjectSettingsDrawer } from "./control-project-settings-drawer";
import { MobileSessionList } from "./mobile-session-list";
import { ExternalRunConversation } from "./external-run-conversation";
import type { ExternalRunWorkspaceRenderer } from "@/components/pane-content/agent-pane/external-run-pane";
import { useControlSessions } from "./use-control-sessions";
import { useControlSend } from "./use-control-send";
import { useControlMessageQueue } from "./use-control-message-queue";
import { latestControlContext } from "@/lib/control/context-usage";
import { useControlSessionContext } from "./use-control-session-context";
import { useControlSessionUrl } from "./use-control-session-url";
import { UNLINKED_GROUP_NAME } from "@/lib/control/session-groups";
import {
  canonicalizeControlSessionProjects,
  resolveNewSessionRepoId,
} from "@/lib/control/session-project";
import { useControlWorktrees } from "./use-control-worktrees";
import { WorktreesPanel } from "./worktrees-panel";
import { useControlChats } from "./use-control-chats";
import { useControlChatError } from "./use-control-chat-error";
import { useControlChatComposer } from "./use-control-chat-composer";
import { useControlSessionActions } from "./use-control-session-actions";
import { useControlSandboxStart } from "./use-control-sandbox-start";
import { useControlComposerActions } from "./use-control-composer-actions";
import { useControlSessionPlan } from "./plan/use-control-session-plan";
import { markApprovablePlan } from "./plan/plan-timeline";
import { useControlWorkers } from "./use-control-workers";
import { useSessionArchive } from "./use-session-archive";
import { useControlShortcuts } from "@/hooks/use-control-shortcuts";
import { type ControlSandboxTarget, useControlSandboxDeepLink } from "./use-control-sandbox-deep-link";
export type ControlShellProps = {
  initialData: ControlSeedData;
  initialMissionId?: string;
  initialRepo?: { id: string; full_name: string };
  initialSandbox?: ControlSandboxTarget;
};
function ControlShellInner({ initialData, initialMissionId, initialRepo, initialSandbox }: ControlShellProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { scope } = useParams<{ scope: string }>();
  const [missions, setMissions] = useState<Mission[]>(initialData.missions);
  const workspaces = initialData.workspaces;
  const [selectedMissionId, setSelectedMissionId] = useState<string>(
    initialMissionId || searchParams.get("mission") || missions[0]?.id || ""
  );
  const [focusSandboxId, setFocusSandboxId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const persistRef = useRef<
    (sessionId: string, messages: UIMessage[]) => Promise<void>
  >(async () => {});
  const mission = useMemo(
    () => missions.find((m) => m.id === selectedMissionId) || missions[0],
    [missions, selectedMissionId]
  );
  const getWorkspace = useCallback(
    (id: string) => workspaces.find((w) => w.id === id),
    [workspaces]
  );
  const getWorktree = (id: string) =>
    initialData.worktrees.find((worktree) => worktree.id === id);
  const activeChatId =
    (sessionId ?? selectedMissionId) || "unselected-control-session";
  const taskTools = useTaskTools(activeChatId);
  const { openTool, closeTool } = taskTools;
  const view: ControlView = taskTools.tool === "sandboxes" || taskTools.tool === "worktrees" ? taskTools.tool : "chat";
  const setView = useCallback((next: ControlView) => {
    if (next === "chat") closeTool();
    else openTool(next);
  }, [closeTool, openTool]);
  const persistChat = useCallback((id: string, finished: UIMessage[]) => {
    return persistRef.current(id, finished);
  }, []);
  const {
    messages,
    sendMessage,
    status,
    stop,
    error: activeChatError,
    persistError,
    clearError: clearActiveChatError,
    activeChat,
    runningSessionIds,
    reserveArchiveSession,
    setSessionMessages,
    removeSession,
    addToolApprovalResponse,
  } = useControlChats({
    activeChatId,
    onPersist: persistChat,
  });
  const {
    error: localChatError,
    setError: setChatError,
    removeError: removeChatError,
  } = useControlChatError(activeChatId);
  const [composerInput, setComposerInput, removeComposerDraft] =
    useControlChatComposer(activeChatId);
  const removeSessionState = useCallback(
    (id: string) => {
      removeSession(id);
      removeChatError(id);
      removeComposerDraft(id);
    },
    [removeChatError, removeComposerDraft, removeSession]
  );
  const getActiveChatError = useCallback(() => activeChat.error, [activeChat]);
  const getActiveChatMessages = useCallback(() => activeChat.messages, [activeChat]);
  const chatPending = status === "streaming" || status === "submitted";
  const controlWorktrees = useControlWorktrees({ sessionId, chatPending });
  const controlWorkers = useControlWorkers(sessionId, chatPending, messages.findLast((message) => message.role === "user")?.id ?? null);
  const terminalMessages = useMemo(() => [...currentTurnMessages(messages), ...controlWorkers.messages], [messages, controlWorkers.messages]);
  const { loading: sandboxesLoading } = useSandboxSync();
  const sandboxesById = useSandboxStore((state) => state.sandboxesById);
  const allSandboxes = useMemo(
    () =>
      Object.values(sandboxesById).sort((a, b) =>
        (b.last_active_at ?? "").localeCompare(a.last_active_at ?? "")
      ),
    [sandboxesById]
  );
  const { repos, isLoading: reposLoading, mutate: mutateRepos } = useRepos();
  const {
    sessions,
    sessionsLoaded,
    sessionsError, selectionError, retryList, retrySelection, restoringSelection,
    selectSession,
    createSession,
    updateSession,
    deleteSession,
    persistSession,
    setSessionArchived,
  } = useControlSessions({
    sessionId,
    setSessionId,
    setSessionMessages,
    removeSessionMessages: removeSessionState,
    deepLinkTarget: searchParams.get("mission") ?? initialMissionId,
    skipRestore: Boolean(initialRepo),
    chatPending,
  });
  const archiveState = useSessionArchive({ setSessionArchived, reserveArchiveSession });
  const archiveSessions = useMemo(
    () => canonicalizeControlSessionProjects(archiveState.sessions, repos),
    [archiveState.sessions, repos]
  );
  const archive = {
    ...archiveState,
    sessions: archiveSessions,
  };
  const displaySessions = useMemo(
    () => canonicalizeControlSessionProjects(sessions, repos),
    [repos, sessions]
  );
  const activeSession =
    displaySessions.find((entry) => entry.id === sessionId) ?? null;
  const {
    newMission,
    newSessionTarget,
    newSessionRequest,
    startNewSession,
    closeNewSession,
    deleteChat,
  } = useControlSessionActions({
    sessionId,
    sessions: displaySessions,
    deleteSession,
    initialTarget: initialRepo ? { repoId: initialRepo.id, project: initialRepo.full_name } : undefined,
  });
  const newSessionRepoId = useMemo(
    () => resolveNewSessionRepoId(newSessionTarget, activeSession, repos),
    [activeSession, newSessionTarget, repos]
  );
  const {
    activeRepo,
    sandboxes,
    activeSandbox,
    requestContext,
    selectSandbox,
  } = useControlSessionContext({
    activeSession,
    repos,
    allSandboxes,
    messages,
    sessionId,
    selectedMissionId,
    missionTitle: activeSession?.title ?? mission?.title ?? null,
  });
  const handleStartSandbox = useControlSandboxStart(activeRepo, selectSandbox);
  const showSandboxHealth = useCallback((id: string) => { setView("sandboxes"); setFocusSandboxId(id); }, [setView]);
  const openPreview = useCallback(() => openTool("preview"), [openTool]);
  useControlSandboxDeepLink({ target: initialSandbox, sessionId, sandboxes, selectSandbox, showSandboxHealth, openPreview });

  const handleSelectSession = useCallback(
    (id: string) => {
      closeNewSession();
      void selectSession(id);
    },
    [closeNewSession, selectSession]
  );

  useEffect(() => {
    persistRef.current = persistSession;
  }, [persistSession]);
  const initialMessage = usePendingInitialMessage({
    selectedMissionId: sessionId ?? "",
    status,
    sendMessage,
    getChatError: getActiveChatError, getChatMessages: getActiveChatMessages, clearChatError: clearActiveChatError, messages,
    requestContext,
  });

  const queueInitialMessage = initialMessage.queue;
  const handleSend = useControlSend({
    sendMessage,
    setChatError,
    clearChatError: clearActiveChatError,
    getChatError: getActiveChatError,
    requestContext,
  });
  const messageQueue = useControlMessageQueue({ sessionId: activeChatId, runningSessionIds, send: handleSend });
  const handleToolApprovalResponse = useToolApprovalHandler(
    addToolApprovalResponse
  );
  const handleCreateMission = useCallback(
    async (
      text: string,
      project: string,
      repoId: string | null,
      options: NewSessionSendOptions,
      createdRepo?: (typeof repos)[number]
    ) => {
      if (createdRepo)
        await mutateRepos(
          (current) => [createdRepo, ...(current ?? []).filter((repo) => repo.id !== createdRepo.id)],
          { revalidate: false }
        );
      const missionTitle =
        text.slice(0, 80) || options.files[0]?.filename || "New session";
      const createdSessionId = await createSession(
        missionTitle,
        project,
        repoId,
        text,
        options.model,
        options.parallelGroupId,
        options.mode
      );
      if (!createdSessionId) {
        if (!createdRepo)
          setChatError(
            "Could not create the session. Try again."
          );
        return false;
      }
      const id = createdSessionId;
      const newMissionObj: Mission = {
        id,
        title: missionTitle.slice(0, 80),
        ws: "",
        status: "active",
        pinned: false,
        age: "now",
        cost: 0,
        base: "main",
        env: "-",
        permissions: options.permissions,
        approval: "Human merge",
        sandbox: "container-med",
        archived: false,
        targets: [],
        timeline: [],
      };
      setMissions((prev) => [newMissionObj, ...prev]);
      setSelectedMissionId(id);
      closeNewSession();
      setChatError(null);
      await queueInitialMessage({ missionId: id, text, options });
      return true;
    },
    [
      closeNewSession,
      createSession,
      mutateRepos,
      queueInitialMessage,
      repos,
      setChatError,
    ]
  );

  const handleCreateSessions = useParallelSessionLaunch({ create: handleCreateMission, refreshList: retryList });
  const contextUsage = latestControlContext(messages);
  const combinedTimeline = buildCombinedTimeline(mission?.timeline, messages);

  const previewUrl =
    activeSandbox?.runtime_summary.status === "running"
      ? (activeSandbox.runtime_summary.preview_url ?? null)
      : null;
  const hasSession = Boolean(sessionId || mission);
  const chatError =
    initialMessage.error ?? localChatError ?? activeChatError?.message ?? persistError ?? null;

  const { selectModel, sendInstruction, sendMessage: sendChatText } = useControlComposerActions({
    updateSession,
    setChatError,
    send: handleSend,
    openChat: useCallback(() => setView("chat"), [setView]),
  });
  const sessionPlan = useControlSessionPlan({ sessionId, messages, pending: chatPending, send: sendChatText });
  const timelineEvents = markApprovablePlan(combinedTimeline, sessionPlan.canApprove);

  useControlSessionUrl({
    scope,
    searchParams,
    sessionId,
    sessions,
    sessionsLoaded,
  });

  const { handleCopyLink, handleExportTranscript } = useControlShareActions({ sessionId: sessionId ?? selectedMissionId, scope, title: activeSession?.title ?? mission?.title ?? "control-session", messages });

  useEffect(() => {
    const listener = () => setView("sandboxes");
    window.addEventListener(CONTROL_VIEW_EVENT, listener);
    return () => window.removeEventListener(CONTROL_VIEW_EVENT, listener);
  }, [setView]);

  const shellView = resolveShellView({ newMission, hasMission: Boolean(mission && sessionId), sessionId, sessionsLoaded, restoring: restoringSelection });
  useControlShortcuts({ tools: shellView === "mission" ? taskTools : null, sessionIds: displaySessions.map((entry) => entry.id), selectedSessionId: sessionId, onSelectSession: handleSelectSession, onNewSession: () => startNewSession() });
  const loadState = { loaded: sessionsLoaded, error: sessionsError, onRetry: () => void retryList() };
  if (shellView !== "mission") {
    return (
      <NewMissionView
        loading={shellView === "loading"} reposLoading={reposLoading} loadState={loadState} selectionError={selectionError} retrySelection={() => void retrySelection()}
        repos={repos}
        sessions={displaySessions}
        sessionId={sessionId}
        workingIds={runningSessionIds}
        canCancel={Boolean(sessionId)}
        onCancel={closeNewSession}
        onCreate={handleCreateSessions}
        onSelectSession={handleSelectSession}
        onNewSession={startNewSession}
        onDeleteSession={deleteChat}
        archive={archive}
        preferredRepoId={newSessionRepoId}
        composerKey={newSessionRequest}
      />
    );
  }

  const sessionListProps = {
    loadState, sessions: displaySessions, selectedId: sessionId,
    workingIds: runningSessionIds, onSelect: handleSelectSession,
    onNew: startNewSession, onDelete: deleteChat, archive, repos,
  };
  const renderWorkspace: ExternalRunWorkspaceRenderer = ({ messages: taskMessages, running, children, onFeedback }) => <TaskWorkspace
    sessionId={activeChatId} repo={activeRepo} sandbox={activeSandbox}
    messages={taskMessages} terminalMessages={activeSession?.external_run_id && messages.length === 0 ? taskMessages : terminalMessages} pending={running}
    tools={taskTools} onSelectSandbox={selectSandbox} onFeedback={onFeedback} onSendMessage={activeSession?.external_run_id && messages.length === 0 ? undefined : sendChatText} plan={activeSession?.external_run_id && messages.length === 0 ? undefined : sessionPlan}
    contextBar={<WorkspaceTabs view={view} onViewChange={setView} sandboxes={sandboxes} worktrees={controlWorktrees.worktrees} repositoryName={activeRepo?.full_name ?? "Repository"} selectedSandboxId={activeSandbox?.id ?? null}
      onFocusSandbox={id => { selectSandbox(id); setFocusSandboxId(id); }} />}
    sandboxes={<SandboxesPanel sandboxes={sandboxes} loading={sandboxesLoading} hasRepository={Boolean(activeRepo)} repositoryLoading={reposLoading}
      selectedSandboxId={activeSandbox?.id ?? null} focusSandboxId={focusSandboxId} onClearFocus={() => setFocusSandboxId(null)}
      onSelectSandbox={selectSandbox} onStartSandbox={handleStartSandbox} onOpenPreview={() => taskTools.openTool("preview")} />}
    worktrees={<WorktreesPanel worktrees={controlWorktrees.worktrees} loading={controlWorktrees.loading} error={controlWorktrees.error}
      onRefresh={controlWorktrees.refresh} onAction={controlWorktrees.act} onDiff={controlWorktrees.loadDiff} />}
  >{children}</TaskWorkspace>;
  return (
    <div className="app-control-shell bg-ink-950 text-ink-100 flex h-full overflow-hidden">
      <SessionList {...sessionListProps} />
      {activeSession?.external_run_id && messages.length === 0 ? <div className="flex min-w-0 flex-1 flex-col"><div className="border-b border-ink-800 px-4 py-1 md:hidden"><MobileSessionList {...sessionListProps} /></div><ExternalRunConversation key={activeSession.id} session={{ ...activeSession, external_run_id: activeSession.external_run_id }} renderWorkspace={renderWorkspace} onContinued={async draft => { if (!await selectSession(activeSession.id)) throw new Error("Could not reload this session. Try again."); setComposerInput(draft); }} /></div> : <div className="control-task-column flex min-w-0 flex-1 flex-col">
        <ControlTopBar
          sessionNavigation={<MobileSessionList {...sessionListProps} />}
          laneChip={<LaneChip session={activeSession} sessions={displaySessions} onOpenLane={handleSelectSession} onArchive={archive.archive} />}
          projectName={
            (activeSession ? (activeSession.repo_id ? activeSession.project : UNLINKED_GROUP_NAME) : null) ??
            (mission ? (getWorkspace(mission.ws)?.name ?? null) : null)
          } projectRepo={activeSession?.repo_id ? activeRepo : null}
          sessionTitle={activeSession?.title ?? mission?.title ?? null}
          branch={resolveCommitPushBranch(activeSandbox)}
          hasSession={hasSession}
          chatPending={chatPending}
          previewUrl={previewUrl}
          repoFullName={activeRepo?.full_name ?? null}
          directCommands={{ sessionId, sandbox: activeSandbox, openCommands: () => taskTools.openDrawer("commands") }}
          onSendInstruction={sendInstruction}
          onOpenTerminal={() => taskTools.openDrawer("terminal")}
          onOpenPreview={() => taskTools.openTool("preview")}
          onStartSandbox={handleStartSandbox}
          onScheduleAutomation={() =>
            router.push(scopedHref(scope, "/automations"))
          }
          onRename={(title) => {
            void updateSession({ title });
          }}
          onArchive={() => {
            if (activeSession) void archive.archive([activeSession]);
          }}
          onExportTranscript={handleExportTranscript}
          onCopyLink={handleCopyLink}
        />
        {renderWorkspace({ messages, running: chatPending, onFeedback: text => setComposerInput([composerInput, text].filter(Boolean).join("\n\n")), children:
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <Timeline
                  key={activeChatId}
                  events={timelineEvents}
                  worktrees={initialData.worktrees}
                  getWorktree={getWorktree}
                  onApprove={(idx) => {
                    if (timelineEvents[idx]?.kind === "plan") return void sessionPlan.approve();
                    if (combinedTimeline[idx]?.kind !== "approval") return;
                    setMissions((prev) =>
                      approveMissionEvent(prev, selectedMissionId, idx)
                    );
                  }}
                  onToolApprovalResponse={handleToolApprovalResponse}
                  pending={chatPending}
                  activeMessageId={status === "streaming" ? messages.findLast(message => message.role === "assistant")?.id : undefined}
                  trailing={
                    <TimelineTrailing
                      messages={messages}
                      chatPending={chatPending}
                      sandboxId={
                        activeSandbox?.runtime_summary.status === "running"
                          ? activeSandbox.id
                          : null
                      }
                      sessionId={sessionId}
                      workers={controlWorkers} queue={messageQueue}
                      onOpenChanges={() => taskTools.openTool("changes")}
                      onOpenCommands={() => taskTools.openDrawer("commands")}
                    />
                  }
                />
                <ControlErrorBanner message={selectionError} onRetry={() => void retrySelection()} />
                <ControlErrorBanner message={chatError} onRetry={initialMessage.error ? initialMessage.retry : undefined} />
                <TurnProgress messages={messages} status={status} workers={controlWorkers.workers} />
                <Composer
                  key={`composer-${activeChatId}`}
                  value={composerInput}
                  onChange={setComposerInput}
                  onSend={handleSend} onQueue={messageQueue.enqueue}
                  pending={chatPending} archiving={archive.archivingId === activeChatId}
                  onStop={stop}
                  initialModelId={activeSession?.model_id ?? null}
                  onModelSelect={selectModel}
                  contextUsage={contextUsage} repoId={activeRepo?.id ?? null}
                  plan={sessionPlan}
                />
              </div>
        })}
      </div>}
    </div>
  );
}
export function ControlShell(props: ControlShellProps) {
  return (
    <SandboxLaunchProvider>
      <WorkspaceMotion><ControlShellInner {...props} /></WorkspaceMotion>
      <ControlProjectSettingsDrawer />
    </SandboxLaunchProvider>
  );
}
