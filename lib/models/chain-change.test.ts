import { describe, expect, it } from "vitest";
import { describeChainChange } from "./chain-change";

const names: Record<string, string> = {
  sonnet: "Claude Sonnet 4.5",
  gpt: "GPT-5",
  gemini: "Gemini 2.5 Pro",
};
const nameOf = (id: string) => names[id] ?? id;
const saved = { primary: "sonnet", fallbacks: ["gpt"] };

describe("describeChainChange", () => {
  it("should name an added fallback and its position", () => {
    expect(
      describeChainChange(
        { primary: "sonnet", fallbacks: ["gpt", "gemini"] },
        saved,
        nameOf
      )
    ).toBe("Unsaved changes. Gemini 2.5 Pro added as fallback 2.");
  });

  it("should name a new primary and a removed fallback", () => {
    expect(
      describeChainChange({ primary: "gemini", fallbacks: [] }, saved, nameOf)
    ).toBe(
      "Unsaved changes. Gemini 2.5 Pro is the new primary. GPT-5 removed."
    );
  });

  it("should report a reorder when nothing was added or removed", () => {
    expect(
      describeChainChange(
        { primary: "sonnet", fallbacks: ["gemini", "gpt"] },
        { primary: "sonnet", fallbacks: ["gpt", "gemini"] },
        nameOf
      )
    ).toBe("Unsaved changes. Fallback order changed.");
  });

  it("should not call a swap with the primary a removal", () => {
    expect(
      describeChainChange(
        { primary: "gpt", fallbacks: ["sonnet"] },
        saved,
        nameOf
      )
    ).toBe("Unsaved changes. GPT-5 is the new primary.");
  });
});
