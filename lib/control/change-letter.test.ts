import { describe, expect, it } from "vitest";
import { changeLetter, changeTotals } from "./change-letter";

describe("changeLetter", () => {
  it("should mark a new file as added", () => {
    expect(
      changeLetter({
        patch:
          "diff --git a/x b/x\nnew file mode 100644\n--- /dev/null\n+++ b/x",
      })
    ).toBe("A");
  });

  it("should mark a removed file as deleted", () => {
    expect(
      changeLetter({
        patch:
          "diff --git a/x b/x\ndeleted file mode 100644\n--- a/x\n+++ /dev/null",
      })
    ).toBe("D");
  });

  it("should mark an edited or patch-less file as modified", () => {
    expect(
      changeLetter({ patch: "--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b" })
    ).toBe("M");
    expect(changeLetter({ patch: null })).toBe("M");
  });
});

describe("changeTotals", () => {
  it("should sum additions and deletions", () => {
    expect(
      changeTotals([
        { additions: 57, deletions: 31 },
        { additions: 3, deletions: 0 },
      ])
    ).toEqual({ additions: 60, deletions: 31 });
  });
});
