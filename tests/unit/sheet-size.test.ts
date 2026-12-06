import assert from "node:assert/strict";
import test from "node:test";

import { readSheetSize, sheetSizeKey } from "../../components/ui/sheet-size";

function storage(entries: Record<string, string>) {
  return { getItem: (key: string) => entries[key] ?? null };
}

test("each resizable sheet stores its size under its own key", () => {
  assert.equal(
    sheetSizeKey("project-settings"),
    "mogplex.sheet.size.project-settings"
  );
  assert.notEqual(
    sheetSizeKey("project-settings"),
    sheetSizeKey("run-details")
  );
});

test("a sheet reads its own saved size first", () => {
  const saved = storage({
    "mogplex.sheet.size.project-settings": "640",
    "mogplex.sheet.size.right": "500",
  });
  assert.equal(readSheetSize(saved, "project-settings"), 640);
});

test("the project settings drawer keeps a width saved under the old shared key", () => {
  const saved = storage({ "mogplex.sheet.size.right": "500" });
  assert.equal(readSheetSize(saved, "project-settings"), 500);
});

test("another sheet does not inherit the old shared width", () => {
  const saved = storage({ "mogplex.sheet.size.right": "500" });
  assert.equal(readSheetSize(saved, "run-details"), null);
});

test("an empty, zero or non-numeric value counts as no saved size", () => {
  for (const value of ["", "0", "-20", "wide"]) {
    assert.equal(
      readSheetSize(storage({ "mogplex.sheet.size.notes": value }), "notes"),
      null
    );
  }
});
