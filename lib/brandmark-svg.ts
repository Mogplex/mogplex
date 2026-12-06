import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MOGPLEX_LOCKUP_SIZE,
  MogplexLockup,
} from "@/components/brand/mogplex-lockup";

/** The standalone lockup file is the component at four times its default size. */
const BRANDMARK_SVG_SCALE = 4;

/**
 * The brandmark SVG exactly as `scripts/render-brand-assets.ts` writes it to
 * `public/mogplex-brandmark.svg`, so a test can hold the file to the vector.
 */
export function brandmarkSvg(): string {
  const markup = renderToStaticMarkup(
    createElement(MogplexLockup, {
      width: MOGPLEX_LOCKUP_SIZE.width * BRANDMARK_SVG_SCALE,
      height: MOGPLEX_LOCKUP_SIZE.height * BRANDMARK_SVG_SCALE,
      style: undefined,
    })
  );
  return `${markup}\n`;
}

/**
 * The transactional email logos: the lockup on a transparent ground, in the
 * colour of the glyphs. The boxes are the previous exports' pixel sizes, kept
 * so the templates in `emails/` can go on displaying the 788 x 172 pair at
 * 165 x 36. The lockup's aspect (108.75 x 24) is slightly narrower than the
 * old file's (197 x 43), so it fills each box's height and leaves about four
 * pixels of transparent margin on either side.
 */
export const EMAIL_LOGOS = [
  {
    file: "public/email/mogplex-logo-black.png",
    width: 788,
    height: 172,
    color: "#000000",
  },
  {
    file: "public/email/mogplex-logo-white.png",
    width: 788,
    height: 172,
    color: "#ffffff",
  },
  {
    file: "public/email/mogplex-brandmark-black.png",
    width: 182,
    height: 40,
    color: "#000000",
  },
  {
    file: "public/email/mogplex-brandmark-white.png",
    width: 182,
    height: 40,
    color: "#ffffff",
  },
] as const;
