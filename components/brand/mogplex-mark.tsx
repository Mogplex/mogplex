import type { SVGProps } from "react"

/**
 * The pixel cat's outer silhouette on its 11 x 10 cell grid (one unit per
 * cell): two one-cell ears stepping down to the head, a flat base.
 */
export const MOGPLEX_MARK_BODY_PATH =
  "M1 0H2V1H3V2H4V3H7V2H8V1H9V0H10V1H11V9H10V10H1V9H0V1H1Z"

/**
 * The eyes (left, right) on the same grid: a three-cell bar with a one-cell
 * point towards the nose, so the pair reads as two arrows looking inward.
 * MogplexFace animates these on top of the body.
 */
export const MOGPLEX_MARK_EYE_PATHS = [
  "M3 4H2V7H3V6H4V5H3Z",
  "M9 4H8V5H7V6H8V7H9Z",
] as const

/**
 * The mark: the body with the eyes cut out by the even-odd rule. The app
 * icons, favicon and manifest images are rendered from this same path on a
 * #151515 square.
 */
export const MOGPLEX_MARK_PATH = `${MOGPLEX_MARK_BODY_PATH}${MOGPLEX_MARK_EYE_PATHS.join("")}`

/** An 18-cell box keeps the glyph's footprint where the previous mark sat. */
export const MOGPLEX_MARK_VIEWBOX = "-3.5 -4 18 18"

/** The glyph's own 11 x 10 box, for places that size the cat itself. */
export const MOGPLEX_MARK_TIGHT_VIEWBOX = "0 0 11 10"

/**
 * The mark in its padded box by default, so it sits where the previous mark
 * sat; `tight` draws the glyph edge to edge, so a CSS height of 10n pixels
 * gives n pixels per cell.
 */
export function MogplexMark({
  className,
  tight = false,
  ...rest
}: Omit<SVGProps<SVGSVGElement>, "viewBox" | "xmlns" | "fill"> & {
  tight?: boolean
}) {
  return (
    <svg
      viewBox={tight ? MOGPLEX_MARK_TIGHT_VIEWBOX : MOGPLEX_MARK_VIEWBOX}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      <path fillRule="evenodd" clipRule="evenodd" d={MOGPLEX_MARK_PATH} />
    </svg>
  )
}
