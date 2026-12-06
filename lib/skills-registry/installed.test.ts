import { describe, expect, it } from "vitest";
import {
  installedSkillNames,
  isRegistrySkillInstalled,
  registrySkillTag,
} from "./installed";

describe("isRegistrySkillInstalled", () => {
  const installed = installedSkillNames([
    { name: "Vercel-React-Best-Practices " },
    { name: "review-bot" },
  ]);

  it("should match the registry name without regard to case or spacing", () => {
    expect(
      isRegistrySkillInstalled(installed, {
        name: "vercel-react-best-practices",
      })
    ).toBe(true);
  });

  it("should match on the registry skill id when the name differs", () => {
    expect(
      isRegistrySkillInstalled(installed, {
        name: "Review Bot",
        skillId: "review-bot",
      })
    ).toBe(true);
  });

  it("should match on the registry tag when the saved name differs from the listing", () => {
    const tagged = installedSkillNames([
      {
        name: "Review Bot",
        tags: [
          registrySkillTag({
            source: "acme/toolbox",
            skillId: "review-bot-pro",
          }),
        ],
      },
    ]);
    expect(
      isRegistrySkillInstalled(tagged, {
        name: "Review Bot - Pro",
        skillId: "review-bot-pro",
        source: "acme/toolbox",
      })
    ).toBe(true);
    expect(
      isRegistrySkillInstalled(tagged, {
        name: "Review Bot - Pro",
        skillId: "review-bot-pro",
        source: "other/repo",
      })
    ).toBe(false);
  });

  it("should leave other entries installable", () => {
    expect(
      isRegistrySkillInstalled(installed, {
        name: "frontend-design",
        skillId: "frontend-design",
      })
    ).toBe(false);
  });
});
