import type { FlowActionNodeData, FlowAwaitEventConfig } from "@/lib/types";

/** One-line summary of what an await-event node is waiting for. */
export function awaitEventDetail(config: FlowAwaitEventConfig | undefined) {
  switch (config?.kind) {
    case "github_comment_added": {
      const filters = [
        config.authorLogin ? `@${config.authorLogin}` : null,
        config.bodyContains ? `contains "${config.bodyContains}"` : null,
      ].filter(Boolean);
      return `GitHub comment${filters.length > 0 ? ` · ${filters.join(" · ")}` : ""}`;
    }
    case "ci_workflow_completed":
      return `${config.workflowName || "(workflow unset)"} · ${config.conclusion}`;
    case "vercel_preview_ready":
      return `Vercel · ${config.environment || "Preview"}`;
    case "manual_approval":
      return config.prompt || "Approval request unset";
    case "github_label_added":
    default:
      return `Label "${config?.labelName || "(unset)"}"${config?.prOnly ? " · PR only" : ""}`;
  }
}

/** One-line summary of an action node's target. */
export function actionDetail(data: FlowActionNodeData) {
  switch (data.operation) {
    case "slack.send_message":
      return data.destination === "trigger_thread"
        ? "Trigger thread"
        : data.channelName
          ? `#${data.channelName}`
          : data.channelId || "Choose a channel";
    case "github.post_comment":
      return data.targetNumber || "Trigger issue or PR";
    case "github.create_issue":
      return data.title || "Add an issue title";
    case "github.update_labels":
      return (
        [...data.addLabels, ...data.removeLabels].join(", ") || "Choose labels"
      );
    case "github.set_status":
      return `${data.state} · ${data.context}`;
    case "github.submit_review":
      return data.event.replace("_", " ").toLowerCase();
    case "github.merge_pull_request":
      return data.pullRequestNumber
        ? `Pull request #${data.pullRequestNumber}`
        : "Trigger pull request";
    default:
      return data.command || "Add a command";
  }
}
