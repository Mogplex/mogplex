import type { SVGProps } from "react"
import { cn } from "@/lib/utils"
import {
  MOGPLEX_MARK_BODY_PATH,
  MOGPLEX_MARK_EYE_PATHS,
  MOGPLEX_MARK_VIEWBOX,
} from "./mogplex-mark"

/**
 * How the face is currently feeling. Hosts map their own state onto a mood:
 * `idle` drifts through a look-around cycle with occasional blinks,
 * `listening` fixes its gaze on the input while the user types,
 * `thinking` narrows its eyes and scans while the assistant is working.
 */
export type MogplexFaceMood = "idle" | "listening" | "thinking"

/**
 * The eye shapes on the mark's cell grid (left, right). `open` is the mark's
 * own cut-out; `wide` fills the two columns the arrow spans; `shut` is the
 * middle row alone, which doubles as the thinking squint.
 */
export const MOGPLEX_FACE_EYES = {
  open: MOGPLEX_MARK_EYE_PATHS,
  wide: ["M2 4H4V7H2Z", "M7 4H9V7H7Z"],
  shut: ["M2 5H4V6H2Z", "M7 5H9V6H7Z"],
} as const

/**
 * The Mogplex mark as a living face: the eyes are drawn on top of the mark's
 * solid body in the background color (see `.mogplex-face-*` in globals.css),
 * so they read as the cut-outs of the static mark. Every move is a whole
 * cell: the eyes hatch in on mount, swap to the shut row for a blink on a
 * slow cycle, occasionally widen between blinks, step left, right and down
 * while idle, and change behavior with `mood`. All motion is CSS-driven and
 * disabled under prefers-reduced-motion. Rendered bare, on the same view box
 * as `MogplexMark`, so it drops in wherever the mark would sit.
 */
export function MogplexFace({
  className,
  mood = "idle",
  ...rest
}: Omit<SVGProps<SVGSVGElement>, "viewBox" | "xmlns" | "fill"> & {
  mood?: MogplexFaceMood
}) {
  return (
    <svg
      viewBox={MOGPLEX_MARK_VIEWBOX}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-mood={mood}
      className={cn("mogplex-face", className)}
      {...rest}
    >
      <path d={MOGPLEX_MARK_BODY_PATH} />
      <g className="mogplex-face-pupils">
        <g className="mogplex-face-lids">
          {(Object.keys(MOGPLEX_FACE_EYES) as Array<keyof typeof MOGPLEX_FACE_EYES>).map(
            (shape) => (
              <g key={shape} className={`mogplex-eyes-${shape}`}>
                {MOGPLEX_FACE_EYES[shape].map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
            )
          )}
        </g>
      </g>
    </svg>
  )
}
