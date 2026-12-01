"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { loadControlSessionList } from "./session-list-data";

export type SetSessionArchived = (session: ControlSessionSummary, archived: boolean) => Promise<ControlSessionSummary | null>;

export function useSessionArchive({ setSessionArchived, reserveArchiveSession }: {
  setSessionArchived: SetSessionArchived;
  reserveArchiveSession: (id: string) => (() => void) | null;
}) {
  const [viewing, setViewing] = useState(false);
  const [sessions, setSessions] = useState<ControlSessionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mutationQueue = useRef<Promise<void>>(Promise.resolve());
  const loadRevision = useRef(0);
  const viewingRef = useRef(false);
  const reserveArchiveRef = useRef(reserveArchiveSession);
  useLayoutEffect(() => { reserveArchiveRef.current = reserveArchiveSession; }, [reserveArchiveSession]);

  const show = useCallback(async () => {
    viewingRef.current = true;
    setViewing(true);
    setLoading(true);
    setError(null);
    const revision = ++loadRevision.current;
    try {
      const archived = await loadControlSessionList(true);
      if (revision === loadRevision.current) setSessions(archived);
    } catch {
      if (revision === loadRevision.current) setError("Could not load archived sessions. Try again.");
    } finally {
      if (revision === loadRevision.current) setLoading(false);
    }
  }, []);

  const runChange = useCallback(async (targets: ControlSessionSummary[], archived: boolean) => {
    setBusy(true);
    setError(null);
    const changed: ControlSessionSummary[] = [];
    let failed = 0;
    let skipped = 0;
    try {
      // Each request uses the displayed revision. A chat that changed since
      // it was listed stays visible; do not rebase an archive over new work.
      for (const target of targets) {
        const release = archived ? reserveArchiveRef.current(target.id) : () => {};
        if (!release) { skipped++; continue; }
        if (archived) setArchivingId(target.id);
        try {
          const result = await setSessionArchived(target, archived).catch(() => null);
          if (result) changed.push(result);
          else failed++;
        } finally {
          release();
          setArchivingId(null);
        }
      }
      loadRevision.current++;
      setLoading(false);
      const ids = new Set(changed.map(session => session.id));
      setSessions(current => archived
        ? [...changed, ...current.filter(session => !ids.has(session.id))]
        : current.filter(session => !ids.has(session.id)));
      // A mutation can finish while show() is still fetching older archives.
      // Replace the invalidated load so recovery always includes those chats.
      if (viewingRef.current) await show();
      if (failed) {
        const message = `Could not ${archived ? "archive" : "restore"} ${failed} ${failed === 1 ? "session" : "sessions"}. Try again.`;
        setError(message);
        if (!archived || !changed.length) toast({ title: message, variant: "destructive" });
      } else if (!changed.length && skipped) {
        toast({ variant: "info", title: "Sessions with active or unsaved work stay in the sidebar." });
      }
      return { changed, failed, skipped };
    } finally {
      setBusy(false);
    }
  }, [setSessionArchived, show]);

  const change = useCallback((targets: ControlSessionSummary[], archived: boolean) => {
    // Toast Undo stays actionable while later operations are in flight.
    // Serialize it behind those operations instead of dropping the request.
    const result = mutationQueue.current.then(() => runChange(targets, archived));
    mutationQueue.current = result.then(() => {}, () => {});
    return result;
  }, [runChange]);

  const archive = useCallback(async (targets: ControlSessionSummary[]) => {
    const { changed, failed, skipped } = await change(targets, true);
    if (!changed.length) return;
    toast({
      variant: failed ? "warning" : "info",
      title: `${changed.length} ${changed.length === 1 ? "session" : "sessions"} archived`,
      description: failed ? `${failed} could not be archived. Try again.` : skipped ? "Sessions with active or unsaved work stay in the sidebar." : undefined,
      action: <ToastAction altText="Restore archived sessions" onClick={() => { void change(changed, false); }}>Undo</ToastAction>,
    });
  }, [change]);

  return {
    viewing, sessions, loading, busy, archivingId, error, show, archive,
    back: () => { viewingRef.current = false; loadRevision.current++; setLoading(false); setViewing(false); setError(null); },
    restore: (session: ControlSessionSummary) => change([session], false),
  };
}

export type SessionArchiveControls = ReturnType<typeof useSessionArchive>;
