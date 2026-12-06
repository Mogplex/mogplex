// Shared class recipes for the kit overlays (dialog, alert dialog, right sheet),
// ported from the design boards' kit.css `.dialog`, `.sheet`, `.ov-head`,
// `.ov-body` and `.ov-foot`. Below 1024px (the phone shell) every dialog and
// right sheet is full-screen with a 56px head, a 44px back arrow and a footer
// pinned to the bottom; from 1024px up it floats with a 52px head and a 28px X.
//
// Strings stay literal so Tailwind's source scan sees every class.

/**
 * Forces full-screen below 1024px, over whatever width/height a call site sets.
 * A form wrapping body and footer grows so the footer still pins to the bottom.
 */
export const OVERLAY_PHONE_FULLSCREEN =
  "max-lg:inset-0! max-lg:h-dvh! max-lg:max-h-none! max-lg:min-h-0! max-lg:w-full! max-lg:max-w-none! max-lg:translate-x-0! max-lg:translate-y-0! max-lg:rounded-none! max-lg:border-0! max-lg:shadow-none! max-lg:[&>form]:flex max-lg:[&>form]:flex-1 max-lg:[&>form]:flex-col";

/** The 52px desktop head row; on a phone a sticky 56px head with a bottom hairline. */
export const OVERLAY_TITLE_ROW =
  "text-foreground flex min-h-[52px] shrink-0 items-center pr-8 text-[15px] leading-[1.6] font-medium tracking-[-0.011em] max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:-mx-5 max-lg:min-h-14 max-lg:border-b max-lg:border-border max-lg:bg-(--overlay-bg) max-lg:pr-3 lg:-mb-4";

/** Leaves room for the 44px back arrow (6px inset) on a phone. */
export const OVERLAY_TITLE_WITH_BACK = "max-lg:pl-[58px]";
export const OVERLAY_TITLE_WITHOUT_BACK = "max-lg:pl-5";

/**
 * Footer bar: hairline on top, right-aligned 28px buttons. On a phone the bar
 * pins to the bottom and buttons share the row at 40px; grouped children wrap
 * to full width. Sticky at -20px so it sits on the dialog's bottom padding.
 */
export const OVERLAY_FOOTER =
  "border-border bg-(--overlay-bg) sticky -bottom-5 z-10 -mx-5 -mb-5 mt-auto flex shrink-0 items-center justify-end gap-2 border-t px-4 py-3 lg:[&_[data-slot=button]]:h-7 lg:[&_[data-slot=button]]:px-2.5 max-lg:flex-wrap max-lg:[&>[data-slot=button]]:flex-1 max-lg:[&>:not([data-slot=button])]:w-full max-lg:[&_[data-slot=button]]:h-10";

/** 28px X at the head's right edge, desktop only in the kit layout. */
export const OVERLAY_CLOSE =
  "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring absolute top-3 right-3 z-20 inline-flex size-7 items-center justify-center rounded-full transition-colors outline-none focus-visible:outline-2 disabled:pointer-events-none max-lg:hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

/** 44px back arrow at the phone head's left edge. */
export const OVERLAY_BACK =
  "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring fixed top-1.5 left-1.5 z-20 inline-flex size-11 items-center justify-center rounded-full transition-colors outline-none focus-visible:outline-2 lg:hidden [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5";

/** Custom layouts keep their own head; the X stays, 44px and pinned on a phone. */
export const OVERLAY_CLOSE_CUSTOM =
  "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring absolute top-3 right-3 z-20 inline-flex size-7 items-center justify-center rounded-full transition-colors outline-none focus-visible:outline-2 disabled:pointer-events-none max-lg:fixed max-lg:top-1.5 max-lg:right-1.5 max-lg:size-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";
