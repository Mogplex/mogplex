/* eslint-disable unicorn/prefer-top-level-await */
/**
 * Renders the brand assets that live as files from the lockup component, so
 * they cannot drift from the vector in components/brand:
 *
 *   public/mogplex-brandmark.svg   the lockup as a standalone SVG
 *   public/email/*.png             the transactional email logos
 *
 * Run `pnpm brand:assets` after changing the mark, the wordmark or the lockup.
 */
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { brandmarkSvg, EMAIL_LOGOS } from "../lib/brandmark-svg";

const root = path.join(import.meta.dirname, "..");

function logoPage(color: string, height: number) {
  return `<!doctype html><html><head><style>
body{margin:0;display:flex;align-items:center;justify-content:center;background:transparent;color:${color}}
svg{display:block;height:${height}px;width:auto}
</style></head><body>${brandmarkSvg()}</body></html>`;
}

async function main() {
  const svg = brandmarkSvg();
  writeFileSync(path.join(root, "public/mogplex-brandmark.svg"), svg);
  console.log("wrote public/mogplex-brandmark.svg");

  const browser = await chromium.launch();
  try {
    for (const logo of EMAIL_LOGOS) {
      const page = await browser.newPage({
        viewport: { width: logo.width, height: logo.height },
        deviceScaleFactor: 1,
      });
      await page.setContent(logoPage(logo.color, logo.height));
      await page.screenshot({
        path: path.join(root, logo.file),
        omitBackground: true,
      });
      await page.close();
      console.log(`wrote ${logo.file} (${logo.width}x${logo.height})`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
