const SHEET_SIZE_KEY_PREFIX = "mogplex.sheet.size";

/**
 * Sizes saved before each resizable sheet had its own key: every right sheet
 * shared `mogplex.sheet.size.right`, and the project settings drawer was the
 * only resizable one, so its saved width lives there.
 */
const LEGACY_SHEET_SIZE_KEYS: Readonly<Record<string, string>> = {
  "project-settings": `${SHEET_SIZE_KEY_PREFIX}.right`,
};

/** The storage key for one resizable sheet's saved width (or height). */
export function sheetSizeKey(sizeId: string) {
  return `${SHEET_SIZE_KEY_PREFIX}.${sizeId}`;
}

function parseSize(value: string | null) {
  const size = Number(value);
  return value !== null && Number.isFinite(size) && size > 0 ? size : null;
}

/**
 * The size a sheet saved under its own key, or under the shared key it used
 * before, so a width someone set is not lost; `null` when there is none.
 */
export function readSheetSize(
  storage: Pick<Storage, "getItem">,
  sizeId: string
): number | null {
  const own = parseSize(storage.getItem(sheetSizeKey(sizeId)));
  if (own !== null) return own;
  const legacyKey = LEGACY_SHEET_SIZE_KEYS[sizeId];
  return legacyKey ? parseSize(storage.getItem(legacyKey)) : null;
}
