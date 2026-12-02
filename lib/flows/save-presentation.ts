export type FlowSaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

type FlowSaveStatusAnnouncementInput = {
  status: FlowSaveStatus;
  error: string | null;
  dirty: boolean;
  savedInSession: boolean;
};

export function flowSaveStatusAnnouncement({
  status,
  error,
  dirty,
  savedInSession,
}: FlowSaveStatusAnnouncementInput) {
  if (status === "error") {
    return `Save failed${error ? `: ${error}` : ""}`;
  }

  return status === "saved" && !dirty && savedInSession ? "Saved" : "";
}

/**
 * The editor header's one-word save state. Autosave waiting to run still
 * counts as unsaved: nothing has reached the server yet.
 */
export function flowSaveStateLabel(status: FlowSaveStatus, dirty: boolean) {
  if (status === "saving") return "Saving…";
  if (status === "error") return "Save failed";
  return dirty || status === "pending" ? "Unsaved" : "Saved";
}
