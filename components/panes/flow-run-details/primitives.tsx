"use client"

import type { CSSProperties, ReactNode } from "react"
import { cn } from "@/lib/utils"

/** The board's section label: 12px text-3, with optional meta on the right. */
export function SectionLabel({ children, meta }: { children: ReactNode; meta?: ReactNode }) {
  return (
    <div className="app-section-label px-0.5">
      <span>{children}</span>
      {meta !== undefined ? <span className="app-meta">{meta}</span> : null}
    </div>
  )
}

/**
 * One section of the run details. `order` places it in the phone's single
 * column, where both desktop columns dissolve into one scroll.
 */
export function DetailsSection({
  order,
  className,
  children,
  testId,
}: {
  order: number
  className?: string
  children: ReactNode
  testId?: string
}) {
  return (
    <section data-testid={testId} style={{ "--run-details-order": order } as CSSProperties} className={cn("flex min-w-0 flex-col max-lg:order-[var(--run-details-order)]", className)}>
      {children}
    </section>
  )
}

/** A two-column definition list: 132px labels, values beside them. */
export function PropList({ children }: { children: ReactNode }) {
  return <dl className="m-0 grid grid-cols-[132px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px] leading-5">{children}</dl>
}

export function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-[var(--text-3)]">{label}</dt>
      <dd className="m-0 min-w-0 break-words text-[var(--text-1)]">{children}</dd>
    </>
  )
}

export const DETAILS_PRE_CLASS =
  "m-0 overflow-auto rounded-lg bg-[var(--app-sidebar)] px-3 py-2.5 font-mono text-[12px] leading-[1.6] whitespace-pre-wrap break-words text-[var(--text-2)] shadow-[inset_0_0_0_1px_var(--line)]"

/** A collapsed block: a section-label summary with a chevron, content under it. */
export function Disclosure({ summary, children, className }: { summary: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={cn("group", className)}>
      <summary className="app-section-label cursor-pointer list-none gap-1.5 px-0.5 text-[var(--text-2)] [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="size-3 text-[var(--text-3)] transition-transform group-open:rotate-90">
          <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {summary}
      </summary>
      <div className="pt-1 pb-2">{children}</div>
    </details>
  )
}
