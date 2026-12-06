import { describe, expect, it } from "vitest";
import { providerLabel } from "./provider-label";

describe("providerLabel", () => {
  it("should return the display name for a known gateway id", () => {
    expect(providerLabel("anthropic")).toBe("Anthropic");
    expect(providerLabel("moonshotai")).toBe("Moonshot AI");
    expect(providerLabel("zai")).toBe("Z.ai");
    expect(providerLabel("openai")).toBe("OpenAI");
  });

  it("should title-case each segment when the id is unknown", () => {
    expect(providerLabel("new-lab")).toBe("New Lab");
  });

  it("should return an empty string when there is no provider", () => {
    expect(providerLabel(null)).toBe("");
    expect(providerLabel("")).toBe("");
  });
});
