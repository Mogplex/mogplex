import { z } from "zod";
import {
  buildRepositoryCheckPlan,
  CHECK_KINDS,
  REPOSITORY_CHECK_LOCKFILES,
  type CheckKind,
} from "@/lib/agents/orchestrator/checks/plan";

/** A header check the operator can run, or why it cannot run here. */
export type OperatorCheck = {
  kind: CheckKind;
  command: string | null;
  reason?: string;
};

/**
 * Project settings store install and dev commands only, so check commands come
 * from the launch directory's package.json scripts, the same source run_checks
 * uses. The probe reads script names and lockfiles; it never prints script
 * bodies or file contents. A manifest that exists but does not parse is
 * reported as unreadable, not missing.
 */
export function buildOperatorCheckProbeCommand() {
  const script = `const fs=require("node:fs");let pkg=null;try{pkg=JSON.parse(fs.readFileSync("package.json","utf8"))}catch{}const scripts=pkg&&pkg.scripts&&typeof pkg.scripts==="object"?Object.fromEntries(Object.entries(pkg.scripts).filter(([,v])=>typeof v==="string"&&v.trim()).map(([k])=>[k,"defined"])):{};console.log(JSON.stringify({available:fs.existsSync("package.json"),parsed:pkg!==null&&typeof pkg==="object"&&!Array.isArray(pkg),packageManager:pkg?pkg.packageManager:undefined,scripts,lockfiles:${JSON.stringify(REPOSITORY_CHECK_LOCKFILES)}.filter(f=>fs.existsSync(f))}))`;
  return `node -e '${script.replace(/'/g, String.raw`'\''`)}'`;
}

const probeSchema = z.object({
  available: z.boolean(),
  /** False when package.json exists but is not a JSON object. */
  parsed: z.boolean().optional(),
  packageManager: z.unknown().optional(),
  scripts: z.record(z.string(), z.string()),
  lockfiles: z.array(z.string()),
});

const NO_MANIFEST = "No package.json in the project directory";
const UNREADABLE = "Could not read the project's scripts";

function unavailable(reason: string): OperatorCheck[] {
  return CHECK_KINDS.map((kind) => ({ kind, command: null, reason }));
}

/** Turn the probe's stdout into one entry per check, with operator-facing reasons. */
export function resolveOperatorChecks(probe: {
  exitCode: number | null;
  stdout: string;
}): OperatorCheck[] {
  if (probe.exitCode !== 0) return unavailable(UNREADABLE);
  const line = probe.stdout.trim().split(/\r?\n/).at(-1) ?? "";
  let parsed: z.infer<typeof probeSchema>;
  try {
    const result = probeSchema.safeParse(JSON.parse(line));
    if (!result.success) return unavailable(UNREADABLE);
    parsed = result.data;
  } catch {
    return unavailable(UNREADABLE);
  }
  if (!parsed.available) return unavailable(NO_MANIFEST);
  if (parsed.parsed === false) return unavailable(UNREADABLE);
  return buildRepositoryCheckPlan(parsed).map((check) => {
    if (check.command) return { kind: check.kind, command: check.command };
    const ambiguous = /package manager/i.test(check.reason ?? "");
    return {
      kind: check.kind,
      command: null,
      reason: ambiguous
        ? "The project's package manager is ambiguous"
        : `No ${check.kind} script in package.json`,
    };
  });
}
