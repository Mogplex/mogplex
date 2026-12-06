import { MogplexMark } from "@/components/brand/mogplex-mark";
import { ClaudeFill, OpenaiFill } from "@/components/icons/harness-icons";

/* ── section data ─────────────────────────────────────────────── */

export const traceRows = [
  {
    label: "planner",
    time: "1.2s",
    offset: "0%",
    width: "24%",
    tone: "is-ink",
  },
  {
    label: "implement",
    time: "18.0s",
    offset: "21%",
    width: "51%",
    tone: "is-selected",
  },
  {
    label: "security",
    time: "2.1s",
    offset: "71%",
    width: "11%",
    tone: "is-green",
  },
  {
    label: "quality",
    time: "2.8s",
    offset: "71%",
    width: "16%",
    tone: "is-green",
  },
  {
    label: "deploy",
    time: "22.0s",
    offset: "86%",
    width: "14%",
    tone: "is-blue",
  },
] as const;

export const harnesses = [
  {
    id: "mogplex",
    label: "Mogplex Native",
    status: "HARNESS READY",
    kicker: "HARNESS READY",
    name: "Mogplex Native",
    icon: MogplexMark,
    chipTone: "is-ink",
    description:
      "The house agent, built into the platform. No CLI to install and no keys to bring — a pipeline runs on hosted models the moment you wire it.",
    bullets: [
      "Zero setup — no CLI, no keys",
      "Hosted models on your balance",
      "Tuned for Mogplex pipelines",
    ],
    yaml: [
      ["harness", "mogplex", true],
      ["model", "claude-opus-5", false],
      ["credentials", "mogplex-hosted", false],
      ["sandbox", "per-run", false],
      ["telemetry", "full", false],
    ],
  },
  {
    id: "claude",
    label: "Claude Code",
    status: "HARNESS READY",
    kicker: "HARNESS READY",
    name: "Claude Code",
    icon: ClaudeFill,
    chipTone: "is-beige",
    description:
      "Keep the Claude Code workflow you know. Mogplex adds the sandbox, the gates, and the run telemetry.",
    bullets: [
      "Existing CLAUDE.md behavior preserved",
      "Keys stay in your vault",
      "Full run telemetry",
    ],
    yaml: [
      ["harness", "claude-code", true],
      ["model", "claude-opus-5", false],
      ["credentials", "vault://platform/anthropic", false],
      ["sandbox", "per-run", false],
      ["telemetry", "full", false],
    ],
  },
  {
    id: "codex",
    label: "Codex",
    status: "HARNESS READY",
    kicker: "HARNESS READY",
    name: "Codex",
    icon: OpenaiFill,
    chipTone: "is-white",
    description:
      "Run Codex against your repos while Mogplex records every tool call, diff, token, and approval.",
    bullets: [
      "OpenAI keys routed through your vault",
      "Repository allowlists",
      "Unified spend and audit reporting",
    ],
    yaml: [
      ["harness", "codex", true],
      ["model", "gpt-5.6-sol", false],
      ["credentials", "vault://platform/openai", false],
      ["sandbox", "per-run", false],
      ["telemetry", "full", false],
    ],
  },
] as const;
