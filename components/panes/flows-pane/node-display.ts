import { isRecord } from "@/lib/flows/run-presentation";
import {
  FLOW_NODE_VARIANTS,
  type AgentContract,
  type FlowNodeLastRun,
  type FlowNodeVariant,
} from "@/lib/flows/node-presentation";
import type { FlowLayoutDirection } from "@/lib/flows/auto-layout";

/**
 * Render-only facts the canvas attaches to a node under `data.display`. They
 * are derived from the draft, the latest run and the agent catalog on every
 * render and never saved with the graph.
 *
 * `variant` is the seam for run replay and proposed patches: the replay view
 * sets fail / done / skip per node, the assistant sets ghost on proposals.
 */
export type FlowNodeDisplay = {
  variant: FlowNodeVariant;
  lastRun: FlowNodeLastRun | null;
  direction: FlowLayoutDirection;
  /** False when an agent has no error route; shows the Add error handler slot. */
  hasErrorHandler: boolean;
  agentContract: AgentContract | null;
  /** Trigger nodes: account and repository scope. */
  scopeLabel: string | null;
  onAddErrorHandler:
    | ((nodeId: string, clientX: number, clientY: number) => void)
    | null;
  /** Run replay: the exit code and error line of a node that failed. */
  runNote?: string | null;
};

const DEFAULT_DISPLAY: FlowNodeDisplay = {
  variant: "default",
  lastRun: null,
  direction: "horizontal",
  hasErrorHandler: true,
  agentContract: null,
  scopeLabel: null,
  onAddErrorHandler: null,
};

function isVariant(value: unknown): value is FlowNodeVariant {
  return (
    typeof value === "string" &&
    (FLOW_NODE_VARIANTS as readonly string[]).includes(value)
  );
}

/** Read `data.display`, tolerating a node that was never decorated. */
export function readNodeDisplay(data: unknown): FlowNodeDisplay {
  const raw = isRecord(data) && isRecord(data.display) ? data.display : null;
  if (!raw) return DEFAULT_DISPLAY;
  return {
    ...DEFAULT_DISPLAY,
    ...(raw as Partial<FlowNodeDisplay>),
    variant: isVariant(raw.variant) ? raw.variant : "default",
    direction: raw.direction === "vertical" ? "vertical" : "horizontal",
  };
}
