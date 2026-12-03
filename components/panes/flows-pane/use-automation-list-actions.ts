import { useActionDialog } from "@/components/action-dialog-provider";
import { useCallback } from "react";
import type { KeyedMutator } from "swr";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import { toast } from "@/hooks/use-toast";
import type { Flow } from "@/lib/types";

async function readError(response: Response, fallback: string) {
  const payload = await response.json().catch(() => null);
  return new Error(payload?.error || fallback);
}

/**
 * Row actions on the automations list. Both update the list cache in place
 * instead of revalidating, for the same stale-response race the editor's
 * create and delete handlers avoid.
 */
export function useAutomationListActions({
  activeTeamId,
  mutateFlows,
}: {
  activeTeamId: string | null;
  mutateFlows: KeyedMutator<Flow[]>;
}) {
  const { confirmAction } = useActionDialog();
  const duplicateFlow = useCallback(
    async (flow: Flow) => {
      try {
        const response = await fetch(`/api/flows/${flow.id}/duplicate`, {
          method: "POST",
          headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
        });
        if (!response.ok) {
          throw await readError(response, "Failed to duplicate automation");
        }
        const duplicate = (await response.json()) as Flow;
        await mutateFlows((current) => [duplicate, ...(current ?? [])], {
          revalidate: false,
        });
        toast({ variant: "success", title: "Automation duplicated" });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error",
          description:
            error instanceof Error
              ? error.message
              : "Failed to duplicate automation",
        });
      }
    },
    [activeTeamId, mutateFlows]
  );

  const deleteFlow = useCallback(
    async (flow: Flow) => {
      if (
        !(await confirmAction({
          title: "Delete automation?",
          description: `Permanently delete "${flow.name}".`,
          actionLabel: "Delete automation",
        }))
      )
        return;
      try {
        const response = await fetch(`/api/flows/${flow.id}`, {
          method: "DELETE",
        });
        if (!response.ok) {
          throw await readError(response, "Failed to delete automation");
        }
        await mutateFlows(
          (current) => current?.filter((entry) => entry.id !== flow.id),
          { revalidate: true }
        );
        toast({
          variant: "info",
          title: "Automation deleted",
          description: `"${flow.name}" was permanently deleted.`,
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error",
          description:
            error instanceof Error
              ? error.message
              : "Failed to delete automation",
        });
      }
    },
    [confirmAction, mutateFlows]
  );

  return { duplicateFlow, deleteFlow };
}
