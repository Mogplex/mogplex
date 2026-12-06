import { MogplexMark } from "@/components/brand/mogplex-mark";
import { ClaudeFill, OpenaiFill } from "@/components/icons/harness-icons";

/* ── section data ─────────────────────────────────────────────── */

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
      ["role", "task", false],
      ["modelOverride", "null", false],
      ["requireApproval", "false", false],
      ["autoMerge", "false", false],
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
      "Keep the Claude Code workflow you know. Mogplex runs it in your repo's sandbox with the same tools and gates as the native agent.",
    bullets: [
      "Reads your CLAUDE.md as usual",
      "Hosted models or your own Anthropic key",
      "Mogplex tools over a run-scoped MCP server",
    ],
    yaml: [
      ["harness", "claude-code", true],
      ["role", "edit", false],
      ["modelOverride", "null", false],
      ["requireApproval", "true", false],
      ["autoMerge", "false", false],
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
      "Signs in through AI Gateway, no key on disk",
      "Mogplex tools over a run-scoped MCP server",
      "Permission requests decided by run mode",
    ],
    yaml: [
      ["harness", "codex", true],
      ["role", "review", false],
      ["modelOverride", "null", false],
      ["requireApproval", "false", false],
      ["autoMerge", "false", false],
    ],
  },
] as const;
