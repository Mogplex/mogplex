import type { FlowGraph } from "@/lib/types";

/** A published version as `GET /api/flows/[id]/versions` returns it. */
export type FlowVersionSummary = {
  id: string;
  flow_id: string;
  version_number: number;
  graph: FlowGraph;
  created_at: string;
};

export type FlowVersionsResponse = {
  versions: FlowVersionSummary[];
  published_version_id: string | null;
};
