"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { UIMessage } from "ai";
import { mergeControlSessionLists } from "@/lib/control/session-list-merge";
import {
  ControlSessionMutationError,
  mutateControlSession,
  persistBackedControlSessionMessages,
  type ControlSessionRecord,
} from "@/lib/control/session-persistence";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import type { ControlSessionMode } from "@/lib/control/session-plan";
import { useRealtimeRouteRefresh } from "@/hooks/use-realtime-route-refresh";
import { loadControlSessionList } from "./session-list-data";
import { controlSelectionFailure } from "@/lib/control/session-list-state";
import { ClientFetchError, fetchJsonObject } from "@/lib/client-fetch";
import { useControlDeepLink } from "./use-control-deep-link";
import { createControlSessionRecord } from "./session-create";
import { useSessionQueueRefresh } from "./use-session-queue-refresh";

const LAST_CONTROL_SESSION_KEY = "mogplex.control.lastSessionId";
const SESSION_EVENTS = [
  { table: "control_sessions", filter: "user_id=eq.$USER_ID" },
];

/** Restores and persists chats with optimistic concurrency and stale-response guards. */
export function useControlSessions({
  sessionId,
  setSessionId,
  setSessionMessages,
  removeSessionMessages,
  deepLinkTarget,
  chatPending = false,
  skipRestore = false,
}: {
  sessionId: string | null;
  setSessionId: (id: string | null) => void;
  setSessionMessages: (sessionId: string, messages: UIMessage[]) => boolean;
  removeSessionMessages: (sessionId: string) => void;
  /** Session id from the URL (?mission=) to restore once the list loads. */
  deepLinkTarget?: string | null;
  chatPending?: boolean;
  skipRestore?: boolean;
}) {
  const [sessions, setSessions] = useState<ControlSessionSummary[]>([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const failedSelectionRef = useRef<string | null>(null);
  const missingSelectionRef = useRef(false);
  const restoreInFlightRef = useRef(false);
  const listRequestRef = useRef(0);
  const updatedAtBySessionRef = useRef(new Map<string, string>());
  const mutationRevisionRef = useRef(0);
  const removedSessionIdsRef = useRef(new Set<string>());
  const selectionRevisionRef = useRef(0);
  const selectedIdRef = useRef(sessionId);
  useLayoutEffect(() => {
    selectedIdRef.current = sessionId;
  }, [sessionId]);
  const restoredSelectionRef = useRef(false);
  const [restoreSettled, setRestoreSettled] = useState(false);
  const refreshRevisionRef = useRef(0);
  const clearSelectionFailure = useCallback((id?: string) => {
    if (id && failedSelectionRef.current !== id) return;
    failedSelectionRef.current = null;
    missingSelectionRef.current = false;
    setSelectionError(null);
  }, []);

  const refreshCurrent = useCallback(async () => {
    if (!sessionId || chatPending) return;
    const requestRevision = ++refreshRevisionRef.current;
    const mutationRevision = mutationRevisionRef.current;
    let record: ControlSessionRecord;
    try {
      record = await fetchJsonObject<ControlSessionRecord>(
        `/api/control/sessions?id=${encodeURIComponent(sessionId)}`,
        "Could not load this chat. Try again."
      );
    } catch (error) {
      if (
        requestRevision === refreshRevisionRef.current &&
        mutationRevision === mutationRevisionRef.current &&
        !removedSessionIdsRef.current.has(sessionId)
      ) {
        failedSelectionRef.current = sessionId;
        const { missing, message } = controlSelectionFailure(error);
        missingSelectionRef.current = missing;
        setSelectionError(message);
      }
      return;
    }
    if (
      requestRevision !== refreshRevisionRef.current ||
      mutationRevision !== mutationRevisionRef.current ||
      record.id !== sessionId
    )
      return;
    // hydrate refuses active streams, unsaved local edits and failed saves.
    if (setSessionMessages(record.id, record.messages ?? [])) {
      updatedAtBySessionRef.current.set(record.id, record.updated_at);
      setSessions((current) =>
        current.map((entry) =>
          entry.id === record.id
            ? { ...entry, updated_at: record.updated_at }
            : entry
        )
      );
    }
  }, [sessionId, chatPending, setSessionMessages]);
  useRealtimeRouteRefresh({
    channelName: "control-conversation",
    specs: SESSION_EVENTS,
    enabled: Boolean(sessionId),
    onInvalidate: refreshCurrent,
  });
  useEffect(() => {
    void refreshCurrent();
    return () => {
      refreshRevisionRef.current++;
    };
  }, [refreshCurrent]);

  const refreshList = useCallback(async () => {
    const revision = mutationRevisionRef.current;
    const request = ++listRequestRef.current;
    setSessionsError(null);
    let fetched: ControlSessionSummary[];
    try {
      fetched = await loadControlSessionList();
    } catch (error) {
      if (request === listRequestRef.current)
        setSessionsError(
          error instanceof ClientFetchError
            ? error.message
            : "Could not load chats. Try again."
        );
      return;
    }
    if (request !== listRequestRef.current) return;
    setSessionsLoaded(true);
    for (const session of fetched) {
      if (!updatedAtBySessionRef.current.has(session.id)) {
        updatedAtBySessionRef.current.set(session.id, session.updated_at);
      }
    }
    // An initial list request can finish after a new session was created.
    // Merge it without overwriting local mutations or reviving archives.
    if (revision !== mutationRevisionRef.current) {
      setSessions((current) =>
        mergeControlSessionLists(current, fetched, removedSessionIdsRef.current)
      );
      return;
    }
    setSessions(fetched);
    if (
      missingSelectionRef.current &&
      !fetched.some((entry) => entry.id === failedSelectionRef.current)
    ) {
      if (selectedIdRef.current === failedSelectionRef.current)
        setSessionId(null);
      failedSelectionRef.current = null;
      missingSelectionRef.current = false;
      setSelectionError(null);
    }
  }, [setSessionId]);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);
  useRealtimeRouteRefresh({
    channelName: "control-session-list",
    specs: SESSION_EVENTS,
    onInvalidate: refreshList,
  });
  useSessionQueueRefresh(refreshList);

  const selectSession = useCallback(
    async (id: string) => {
      const revision = ++selectionRevisionRef.current;
      let record: ControlSessionRecord;
      try {
        record = await fetchJsonObject<ControlSessionRecord>(
          `/api/control/sessions?id=${encodeURIComponent(id)}`,
          "Could not load this chat. Try again."
        );
        if (record.id !== id || !Array.isArray(record.messages))
          throw new Error("Invalid session");
      } catch (error) {
        if (
          revision === selectionRevisionRef.current &&
          !removedSessionIdsRef.current.has(id)
        ) {
          failedSelectionRef.current = id;
          const { missing, message } = controlSelectionFailure(error);
          missingSelectionRef.current = missing;
          setSelectionError(message);
        }
        return false;
      }
      if (
        revision !== selectionRevisionRef.current ||
        removedSessionIdsRef.current.has(id)
      )
        return false;
      const hydrated = setSessionMessages(record.id, record.messages ?? []);
      if (hydrated) {
        updatedAtBySessionRef.current.set(record.id, record.updated_at);
      }
      selectedIdRef.current = record.id;
      restoredSelectionRef.current = true;
      setRestoreSettled(true);
      setSessionId(record.id);
      window.localStorage.setItem(LAST_CONTROL_SESSION_KEY, record.id);
      clearSelectionFailure();
      return true;
    },
    [clearSelectionFailure, setSessionId, setSessionMessages]
  );

  useControlDeepLink(deepLinkTarget, selectSession);
  useEffect(() => {
    if (
      restoredSelectionRef.current ||
      restoreInFlightRef.current ||
      skipRestore ||
      !sessionsLoaded
    )
      return;
    const remembered = window.localStorage.getItem(LAST_CONTROL_SESSION_KEY);
    const target =
      (deepLinkTarget && sessions.some((entry) => entry.id === deepLinkTarget)
        ? deepLinkTarget
        : null) ??
      (remembered && sessions.some((entry) => entry.id === remembered)
        ? remembered
        : null) ??
      sessions[0]?.id ??
      null;
    if (!target || target === sessionId) {
      restoredSelectionRef.current = true;
      setRestoreSettled(true);
      return;
    }
    restoredSelectionRef.current = true;
    setRestoreSettled(false);
    restoreInFlightRef.current = true;
    void selectSession(target).finally(() => {
      restoreInFlightRef.current = false;
      setRestoreSettled(true);
    });
  }, [
    sessions,
    sessionsLoaded,
    deepLinkTarget,
    selectSession,
    sessionId,
    skipRestore,
  ]);

  const createSession = useCallback(
    async (
      title: string,
      project?: string,
      repoId?: string | null,
      request?: string,
      modelId?: string | null,
      parallelGroupId?: string,
      mode?: ControlSessionMode
    ) => {
      const record = await createControlSessionRecord({
        title,
        project,
        repoId,
        request,
        modelId,
        parallelGroupId,
        mode,
      });
      if (!record) return null;
      mutationRevisionRef.current += 1;
      removedSessionIdsRef.current.delete(record.id);
      updatedAtBySessionRef.current.set(record.id, record.updated_at);
      const { messages: createdMessages, ...summary } = record;
      setSessionMessages(record.id, createdMessages ?? []);
      setSessions((current) => [summary, ...current]);
      selectionRevisionRef.current++;
      restoredSelectionRef.current = true;
      setRestoreSettled(true);
      clearSelectionFailure();
      setSessionId(record.id);
      window.localStorage.setItem(LAST_CONTROL_SESSION_KEY, record.id);
      return record.id;
    },
    [clearSelectionFailure, setSessionId, setSessionMessages]
  );

  const persistSession = useCallback(
    async (targetSessionId: string, messages: UIMessage[]) => {
      const expected = updatedAtBySessionRef.current.get(targetSessionId);
      const session = await persistBackedControlSessionMessages({
        sessionId: targetSessionId,
        messages,
        expectedUpdatedAt: expected,
      });
      if (!session) return;
      mutationRevisionRef.current += 1;
      updatedAtBySessionRef.current.set(targetSessionId, session.updated_at);
      setSessions((current) =>
        current.map((entry) =>
          entry.id === targetSessionId
            ? { ...entry, updated_at: session.updated_at }
            : entry
        )
      );
    },
    []
  );

  const removeSessionLocally = useCallback(
    (targetSessionId: string) => {
      clearSelectionFailure(targetSessionId);
      removedSessionIdsRef.current.add(targetSessionId);
      updatedAtBySessionRef.current.delete(targetSessionId);
      setSessions((current) =>
        current.filter((entry) => entry.id !== targetSessionId)
      );
      removeSessionMessages(targetSessionId);
      if (
        selectedIdRef.current === targetSessionId ||
        sessionId === targetSessionId
      ) {
        setSessionId(null);
      }
      if (
        window.localStorage.getItem(LAST_CONTROL_SESSION_KEY) ===
        targetSessionId
      ) {
        window.localStorage.removeItem(LAST_CONTROL_SESSION_KEY);
      }
    },
    [clearSelectionFailure, removeSessionMessages, sessionId, setSessionId]
  );

  const updateSession = useCallback(
    async (fields: {
      title?: string;
      model_id?: string | null;
      pinned?: boolean;
    }): Promise<boolean> => {
      const expected = sessionId
        ? updatedAtBySessionRef.current.get(sessionId)
        : null;
      if (!sessionId || !expected) return false;

      let session: ControlSessionRecord;
      try {
        session = await mutateControlSession({
          sessionId,
          fields,
          expectedUpdatedAt: expected,
        });
      } catch {
        return false;
      }

      mutationRevisionRef.current += 1;
      updatedAtBySessionRef.current.set(sessionId, session.updated_at);
      setSessions((current) =>
        current.map((entry) =>
          entry.id === sessionId
            ? {
                ...entry,
                title: session.title,
                // A rename is an explicit title; show it until the next read.
                queue:
                  entry.queue && session.title !== entry.title
                    ? { ...entry.queue, displayTitle: session.title }
                    : entry.queue,
                model_id: session.model_id,
                pinned: session.pinned,
                updated_at: session.updated_at,
              }
            : entry
        )
      );
      return true;
    },
    [sessionId]
  );

  const deleteSession = useCallback(
    async (targetSessionId: string): Promise<boolean> => {
      let res: Response;
      try {
        res = await fetch(
          `/api/control/sessions?id=${encodeURIComponent(targetSessionId)}`,
          { method: "DELETE" }
        );
      } catch {
        return false;
      }
      if (!res.ok) return false;

      mutationRevisionRef.current += 1;
      selectionRevisionRef.current += 1;
      removeSessionLocally(targetSessionId);
      return true;
    },
    [removeSessionLocally]
  );

  const setSessionArchived = useCallback(
    async (
      target: ControlSessionSummary,
      archived: boolean
    ): Promise<ControlSessionSummary | null> => {
      let session: ControlSessionSummary;
      try {
        session = await mutateControlSession({
          sessionId: target.id,
          fields: { archived },
          expectedUpdatedAt: target.updated_at,
          summary: true,
          rebaseOnConflict: false,
        });
      } catch (error) {
        if (
          error instanceof ControlSessionMutationError &&
          error.status === 409
        ) {
          await refreshList();
        }
        return null;
      }

      mutationRevisionRef.current++;
      if (archived) {
        removeSessionLocally(target.id);
      } else {
        updatedAtBySessionRef.current.set(target.id, session.updated_at);
        removedSessionIdsRef.current.delete(target.id);
        setSessions((current) => [
          session,
          ...current.filter((entry) => entry.id !== target.id),
        ]);
      }
      return session;
    },
    [refreshList, removeSessionLocally]
  );

  return {
    setSessionArchived,
    sessions,
    sessionsLoaded,
    sessionsError,
    selectionError,
    restoringSelection:
      !skipRestore && !restoreSettled && !selectionError && !sessionId,
    retryList: refreshList,
    retrySelection: () =>
      failedSelectionRef.current && !missingSelectionRef.current
        ? selectSession(failedSelectionRef.current)
        : refreshList(),
    selectSession,
    createSession,
    updateSession,
    deleteSession,
    persistSession,
    refreshList,
  };
}
