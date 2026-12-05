import type { SVGProps } from "react"

/**
 * The pixel-cat mark on its 11 x 10 cell grid (one unit per cell), eyes cut
 * out with the even-odd rule. The app icons, favicon and manifest images are
 * rendered from this same path on a #151515 square.
 */
export const MOGPLEX_MARK_PATH =
  "M1 0H2V1H3V2H4V3H7V2H8V1H9V0H10V1H11V9H10V10H1V9H0V1H1ZM3 4H2V7H3V6H4V5H3ZM9 4H8V5H7V6H8V7H9Z"

/** An 18-cell box keeps the glyph's footprint where the previous mark sat. */
export const MOGPLEX_MARK_VIEWBOX = "-3.5 -4 18 18"

/**
 * The previous mark's outer silhouette without the eye cutouts, on a 32-unit
 * box. MogplexFace still animates this geometry.
 */
export const MOGPLEX_MARK_BODY_PATH =
  "M9.5051 7L16 12.2381L22.4949 7L25.5 9.38095V22.7143L23.1735 25H8.82653L6.5 22.7143V9.38095L9.5051 7Z"

/** The previous mark's eye cutouts as standalone shapes (left, right). */
export const MOGPLEX_MARK_EYE_PATHS = [
  "M10.8622 14.4286V19.7619L14.5459 17.0952Z",
  "M21.1378 14.4286V19.7619L17.4541 17.0952Z",
] as const

export function MogplexMark({
  className,
  ...rest
}: Omit<SVGProps<SVGSVGElement>, "viewBox" | "xmlns" | "fill">) {
  return (
    <svg
      viewBox={MOGPLEX_MARK_VIEWBOX}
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
