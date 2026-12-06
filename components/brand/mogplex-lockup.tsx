import type { SVGProps } from "react"
import { MOGPLEX_MARK_PATH } from "./mogplex-mark"
import {
  MOGPLEX_WORDMARK_BASELINE,
  MOGPLEX_WORDMARK_PATHS,
  MOGPLEX_WORDMARK_VIEWBOX,
} from "./mogplex-wordmark"

/**
 * The mark-and-wordmark lockup, in units that are CSS pixels at the default
 * height: the cat is drawn at two pixels per grid cell (22 x 20, whole pixels
 * on a retina display) and sits on the wordmark's baseline, ears above the
 * ascender, with the wordmark at 18 pixels. The brandmark SVG and the email
 * logos are rendered from this same component.
 */
export const MOGPLEX_LOCKUP = {
  cell: 2,
  gap: 8,
  wordmarkScale: 18 / 32,
  height: 24,
} as const

const [, , wordmarkWidth] = MOGPLEX_WORDMARK_VIEWBOX.split(" ").map(Number)
const catHeight = 10 * MOGPLEX_LOCKUP.cell
const wordmarkX = 11 * MOGPLEX_LOCKUP.cell + MOGPLEX_LOCKUP.gap
const wordmarkY = Number(
  (catHeight - MOGPLEX_WORDMARK_BASELINE * MOGPLEX_LOCKUP.wordmarkScale).toFixed(4)
)

/** The lockup's drawing box, in lockup units. */
export const MOGPLEX_LOCKUP_SIZE = {
  width: wordmarkX + wordmarkWidth * MOGPLEX_LOCKUP.wordmarkScale,
  height: MOGPLEX_LOCKUP.height,
} as const

export const MOGPLEX_LOCKUP_VIEWBOX = `0 0 ${MOGPLEX_LOCKUP_SIZE.width} ${MOGPLEX_LOCKUP_SIZE.height}`

type MogplexLockupProps = Omit<
  SVGProps<SVGSVGElement>,
  "viewBox" | "xmlns" | "fill" | "role" | "aria-label"
> & {
  height?: number
}

export function MogplexLockup({
  className,
  height = MOGPLEX_LOCKUP.height,
  ...rest
}: MogplexLockupProps) {
  return (
    <svg
      viewBox={MOGPLEX_LOCKUP_VIEWBOX}
      height={height}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Mogplex"
      className={className}
      style={{ width: "auto" }}
      {...rest}
    >
      <path
        transform={`scale(${MOGPLEX_LOCKUP.cell})`}
        fillRule="evenodd"
        clipRule="evenodd"
        d={MOGPLEX_MARK_PATH}
      />
      <g
        transform={`translate(${wordmarkX} ${wordmarkY}) scale(${MOGPLEX_LOCKUP.wordmarkScale})`}
      >
        {MOGPLEX_WORDMARK_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  )
}
