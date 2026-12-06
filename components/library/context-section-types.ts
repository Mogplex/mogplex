export type { Repo } from "@/lib/types";

export type MemoryLane = "session" | "semantic" | "episodic" | "procedural";
export type MemoryResourceScope = "all" | "personal" | "team";

export type Memory = {
  id: string;
  lane: MemoryLane;
  content: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type MemoryGroups = Record<MemoryLane, Memory[]>;
export type MemoryCounts = Record<MemoryLane, number>;
export type MemoryPayload = { groups: MemoryGroups; counts: MemoryCounts };

export const LANES: MemoryLane[] = [
  "session",
  "semantic",
  "episodic",
  "procedural",
];

/** `desc` heads the lane; `hint` coaches the composer at its foot. */
export const LANE_INFO: Record<
  MemoryLane,
  { label: string; desc: string; hint: string }
> = {
  session: {
    label: "Session",
    desc: "Per-conversation notes. Never injected into Control; pruned after 30 days.",
    hint: "Session notes stay with their conversation, so note what this chat needs to remember.",
  },
  semantic: {
    label: "Facts",
    desc: "Stable facts and preferences. Injected into every Control turn.",
    hint: "Facts reach Control on every turn, so keep each one to a sentence or two.",
  },
  episodic: {
    label: "Events",
    desc: "Notable decisions and outcomes. The newest few reach Control.",
    hint: "Only the newest events reach Control, so record the decision and its outcome.",
  },
  procedural: {
    label: "Procedures",
    desc: "How-to patterns you have accepted. Injected into every Control turn.",
    hint: "Procedures reach Control on every turn, so write each one as a short how-to.",
  },
};

export const SCOPE_LABELS: Record<MemoryResourceScope, string> = {
  all: "All",
  personal: "Personal",
  team: "Team",
};

export interface ContextSectionProps {
  /** Compact mode for split-pane usage */
  compact?: boolean;
  repoId?: string | null;
  repoName?: string | null;
  workspaceSessionId?: string | null;
}
