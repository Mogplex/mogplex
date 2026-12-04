"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { KeyedMutator } from "swr";
import type { Mission } from "@/lib/control/types";
import type { Repo } from "@/lib/types";
import { usePendingInitialMessage } from "./use-pending-initial-message";
import {
  useParallelSessionLaunch,
  type NewSessionSendOptions,
} from "./parallel/use-parallel-launch";
import type { useControlSessions } from "./use-control-sessions";

type PendingInitialMessageInput = Parameters<
  typeof usePendingInitialMessage
>[0];

/**
 * The brand-new session flow: create the session record, open it, and queue
 * its first message through the pending-first-message hook so the draft
 * survives until the server accepts it. Parallel lanes wrap the same create.
 */
export function useControlNewSession({
  sessionId,
  createSession,
  mutateRepos,
  setMissions,
  setSelectedMissionId,
  closeNewSession,
  setChatError,
  refreshList,
  ...chat
}: Omit<PendingInitialMessageInput, "selectedMissionId"> & {
  sessionId: string | null;
  createSession: ReturnType<typeof useControlSessions>["createSession"];
  mutateRepos: KeyedMutator<Repo[]>;
  setMissions: Dispatch<SetStateAction<Mission[]>>;
  setSelectedMissionId: Dispatch<SetStateAction<string>>;
  closeNewSession: () => void;
  setChatError: (message: string | null) => void;
  refreshList: () => Promise<unknown>;
}) {
  const initialMessage = usePendingInitialMessage({
    selectedMissionId: sessionId ?? "",
    ...chat,
  });

  const queueInitialMessage = initialMessage.queue;
  const handleCreateMission = useCallback(
    async (
      text: string,
      project: string,
      repoId: string | null,
      options: NewSessionSendOptions,
      createdRepo?: Repo
    ) => {
      if (createdRepo)
        await mutateRepos(
          (current) => [
            createdRepo,
            ...(current ?? []).filter((repo) => repo.id !== createdRepo.id),
          ],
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
          setChatError("Could not create the session. Try again.");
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
      setChatError,
      setMissions,
      setSelectedMissionId,
    ]
  );

  const createSessions = useParallelSessionLaunch({
    create: handleCreateMission,
    refreshList,
  });
  return { initialMessage, createSessions };
}
