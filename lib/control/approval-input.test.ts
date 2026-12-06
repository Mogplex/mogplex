import { describe, expect, it } from "vitest";
import { summarizeApprovalInput } from "./approval-input";

describe("summarizeApprovalInput", () => {
  it("should show the command a shell tool would run", () => {
    expect(
      summarizeApprovalInput({
        command: "git push --force-with-lease origin work/one",
      })
    ).toBe("git push --force-with-lease origin work/one");
  });

  it("should join a command given as an argument list", () => {
    expect(summarizeApprovalInput({ cmd: ["pnpm", "test", "--run"] })).toBe(
      "pnpm test --run"
    );
  });

  it("should quote argument-list parts that a shell would split", () => {
    expect(
      summarizeApprovalInput({ command: ["printf", "%s", "a; rm -rf ~"] })
    ).toBe("printf %s 'a; rm -rf ~'");
    expect(summarizeApprovalInput({ command: ["echo", "it's"] })).toBe(
      "echo 'it'\\''s'"
    );
  });

  it("should redact a credential in the command", () => {
    const summary = summarizeApprovalInput({
      command:
        "curl -H 'Authorization: Bearer sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789' https://api.example.com",
    });
    expect(summary).not.toContain("abcdefghijklmnopqrstuvwxyz0123456789");
    expect(summary).toContain("https://api.example.com");
  });

  it("should show the path a file tool would touch", () => {
    expect(summarizeApprovalInput({ path: "lib/a.ts", content: "x" })).toBe(
      "lib/a.ts"
    );
  });

  it("should fall back to compact JSON for other inputs", () => {
    expect(summarizeApprovalInput({ repo: "acme/widgets", draft: true })).toBe(
      '{"repo":"acme/widgets","draft":true}'
    );
  });

  it("should clip a long input to one line's worth", () => {
    const summary = summarizeApprovalInput({ command: "x".repeat(500) });
    expect(summary).toHaveLength(240);
    expect(summary?.endsWith("…")).toBe(true);
  });

  it("should have no summary for an empty or missing input", () => {
    expect(summarizeApprovalInput({})).toBeNull();
    expect(summarizeApprovalInput(undefined)).toBeNull();
  });
});
