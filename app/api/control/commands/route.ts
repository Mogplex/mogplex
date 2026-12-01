import {
  createOperatorCheckPlanGetHandler,
  createOperatorCommandPostHandler,
} from "@/lib/control/operator-command-route";

export const dynamic = "force-dynamic";
// Checks run as long as the sandbox exec route allows, not the 300s default.
export const maxDuration = 1800;

export const GET = createOperatorCheckPlanGetHandler();
export const POST = createOperatorCommandPostHandler();
