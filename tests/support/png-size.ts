import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/** Width and height from a PNG file's IHDR chunk, as "WxH". */
export function pngSize(file: string): string {
  const bytes = readFileSync(file);
  assert.equal(bytes.toString("ascii", 1, 4), "PNG", `${file} is not a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}
