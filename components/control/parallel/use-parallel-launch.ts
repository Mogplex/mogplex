"use client";

import { useCallback } from "react";
import type { Repo } from "@/lib/types";
import {
  describeLaneFailure,
  resolveLaneModels,
  type LaneFailure,
} from "@/lib/control/parallel-runs";
import { toast } from "@/hooks/use-toast";
import type { ComposerSendOptions } from "../composer";
import { launchSiblingLane } from "./launch-lanes";

/** New-session options: the composer's, plus the lanes to start. */
export type NewSessionSendOptions = ComposerSendOptions & {
  /** One entry per lane; null follows the composer's model. */
  laneModels?: Array<string | null>;
  /** Set by the launcher on every lane it creates. */
  parallelGroupId?: string;
};

export type CreateSession = (
  text: string,
  project: string,
  repoId: string | null,
  options: NewSessionSendOptions,
  createdRepo?: Repo
) => Promise<boolean>;

/**
 * Wrap the new-session handler: one lane behaves exactly as before. With N
 * lanes, lane 1 is created and opened through the normal path, then lanes
 * 2..N are created in lane order and their first turns queued in the
 * background, all linked by one parallel group id.
 */
export function useParallelSessionLaunch({
  create,
  refreshList,
}: {
  create: CreateSession;
  refreshList: () => Promise<unknown>;
}): CreateSession {
  return useCallback(
    async (text, project, repoId, options, createdRepo) => {
      const models = resolveLaneModels(options.laneModels, options.model);
      if (models.length < 2)
        return create(text, project, repoId, options, createdRepo);
      const groupId = crypto.randomUUID();
      const opened = await create(
        text,
        project,
        repoId,
        { ...options, model: models[0] ?? null, parallelGroupId: groupId },
        createdRepo
      );
      if (!opened) return false;
      const title =
        text.slice(0, 80) || options.files[0]?.filename || "New session";
      const failures: LaneFailure[] = [];
      // Sequential on purpose: creation order is lane order.
      for (const [offset, model] of models.slice(1).entries()) {
        const result = await launchSiblingLane({
          lane: offset + 2,
          groupId,
          title,
          project,
          repoId,
          text,
          model,
          permissions: options.permissions,
          mode: options.mode,
          files: options.files,
        });
        if (!result.ok) {
          const { lane, stage, status, error } = result;
          failures.push({ lane, stage, status, error });
          console.error("[control/parallel] lane did not start", {
            groupId,
            lane,
            stage,
            status,
            error,
          });
        }
      }
      await refreshList().catch(() => undefined);
      if (failures.length > 0) {
        toast.warning({
          title: `${failures.length} of ${models.length} sessions did not start`,
          description: failures.map(describeLaneFailure).join(" "),
        });
      } else {
        toast.success({
          title: `${models.length} sessions started`,
          description: "Use the lane menu in the header to compare them.",
        });
      }
      return true;
    },
    [create, refreshList]
  );
}
