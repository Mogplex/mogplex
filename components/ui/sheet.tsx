'use client'

import * as React from 'react'
import * as SheetPrimitive from '@radix-ui/react-dialog'
import { NavArrowLeft, Xmark } from 'iconoir-react'

import {
  OVERLAY_BACK,
  OVERLAY_CLOSE,
  OVERLAY_PHONE_FULLSCREEN,
} from '@/components/ui/overlay-layout'
import { readSheetSize, sheetSizeKey } from '@/components/ui/sheet-size'
import { cn } from '@/lib/utils'

const SHEET_DEFAULT_WIDTH = 360
const SHEET_DEFAULT_HEIGHT = 360
const SHEET_MIN_WIDTH = 280
const SHEET_MIN_HEIGHT = 180

/**
 * Right sheets use the kit layout: a floating 8px-inset panel (420px unless
 * `--sheet-w` says otherwise) with a 52px head, SheetBody and a footer bar;
 * full-screen with a back arrow below 1024px. Other sides keep their own frame.
 */
const SheetKitContext = React.createContext(false)

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-overlay',
        className,
      )}
      {...props}
    />
  )
}

/**
 * A resizable sheet names itself with `sizeId`, so each one keeps its own
 * stored width instead of sharing one per side.
 */
type SheetResizeProps =
  | { resizable?: false; sizeId?: never; defaultSize?: never }
  | {
      /** Opt-in grip with a stored width (the project settings drawer). */
      resizable: true
      /** Names this sheet's stored size, e.g. `project-settings`. */
      sizeId: string
      /** A resizable sheet's width (or height) until the viewer drags it. */
      defaultSize?: number
    }

function SheetContent({
  className,
  children,
  side = 'right',
  style,
  resizable = false,
  sizeId,
  defaultSize,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> &
  SheetResizeProps & {
    side?: 'top' | 'right' | 'bottom' | 'left'
  }) {
  const kit = side === 'right'
  const horizontal = side === 'left' || side === 'right'
  const storageKey = resizable && sizeId ? sheetSizeKey(sizeId) : null
  const initialSize =
    defaultSize ?? (horizontal ? SHEET_DEFAULT_WIDTH : SHEET_DEFAULT_HEIGHT)
  const [size, setSize] = React.useState(initialSize)
  const [resizing, setResizing] = React.useState(false)
  const activePointerId = React.useRef<number | null>(null)

  React.useEffect(() => {
    if (!storageKey || !sizeId) return
    const storedSize = readSheetSize(window.localStorage, sizeId)
    if (storedSize === null) return
    const max = horizontal ? window.innerWidth - 48 : window.innerHeight - 48
    setSize(
      horizontal
        ? clamp(storedSize, SHEET_MIN_WIDTH, max)
        : clamp(storedSize, SHEET_MIN_HEIGHT, max),
    )
  }, [horizontal, sizeId, storageKey])

  React.useEffect(() => {
    if (!resizing) return

    const onPointerMove = (event: PointerEvent) => {
      if (
        activePointerId.current !== null &&
        event.pointerId !== activePointerId.current
      ) {
        return
      }

      const max = horizontal ? window.innerWidth - 48 : window.innerHeight - 48
      const rawSize =
        side === 'left'
          ? event.clientX
          : side === 'right'
            ? window.innerWidth - event.clientX
            : side === 'top'
              ? event.clientY
              : window.innerHeight - event.clientY
      const nextSize = horizontal
        ? clamp(rawSize, SHEET_MIN_WIDTH, max)
        : clamp(rawSize, SHEET_MIN_HEIGHT, max)
      setSize(nextSize)
      if (storageKey) window.localStorage.setItem(storageKey, String(nextSize))
    }
    const stopResizing = () => {
      activePointerId.current = null
      setResizing(false)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', stopResizing)
    window.addEventListener('pointercancel', stopResizing)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', stopResizing)
      window.removeEventListener('pointercancel', stopResizing)
    }
  }, [horizontal, resizing, side, storageKey])

  const sheetStyle = {
    ...(resizable
      ? horizontal
        ? { width: size, maxWidth: 'calc(100vw - 48px)' }
        : { height: size, maxHeight: 'calc(100vh - 48px)' }
      : {}),
    ...style,
  } as React.CSSProperties

  const resetSize = () => {
    const nextSize = initialSize
    setSize(nextSize)
    if (storageKey) window.localStorage.setItem(storageKey, String(nextSize))
  }

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-resizing={resizing ? 'true' : 'false'}
        className={cn(
          'bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex flex-col gap-4 shadow-[var(--shadow-float)] transition-[transform,opacity] ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500',
          kit &&
            'data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-2 right-2 w-[var(--sheet-w,420px)] max-w-[calc(100vw-16px)] gap-0 overflow-hidden rounded-xl',
          side === 'left' &&
            'data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-0 left-0 h-full w-3/4 sm:max-w-sm',
          side === 'top' &&
            'data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-0 top-0 h-auto',
          side === 'bottom' &&
            'data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-0 bottom-0 h-auto rounded-t-xl',
          className,
          kit && OVERLAY_PHONE_FULLSCREEN,
        )}
        style={sheetStyle}
        {...props}
      >
        {resizable ? (
          <div
            role="separator"
            aria-label="Resize sheet"
            aria-orientation={horizontal ? 'vertical' : 'horizontal'}
            tabIndex={0}
            onDoubleClick={resetSize}
            onPointerDown={(event) => {
              activePointerId.current = event.pointerId
              setResizing(true)
            }}
            className={cn(
              'sheet-resizer absolute z-50 touch-none outline-none max-lg:hidden',
              side === 'left' && 'inset-y-0 right-0 w-2 cursor-col-resize',
              side === 'right' && 'inset-y-0 left-0 w-2 cursor-col-resize',
              side === 'top' && 'inset-x-0 bottom-0 h-2 cursor-row-resize',
              side === 'bottom' && 'inset-x-0 top-0 h-2 cursor-row-resize',
            )}
          />
        ) : null}
        <SheetKitContext.Provider value={kit}>{children}</SheetKitContext.Provider>
        {kit ? (
          <SheetPrimitive.Close data-slot="sheet-back" className={OVERLAY_BACK}>
            <NavArrowLeft />
            <span className="sr-only">Back</span>
          </SheetPrimitive.Close>
        ) : null}
        <SheetPrimitive.Close
          data-slot="sheet-close"
          className={
            kit
              ? OVERLAY_CLOSE
              : 'text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring absolute top-3 right-3 inline-flex size-7 items-center justify-center rounded-full transition-colors outline-none focus-visible:outline-2 disabled:pointer-events-none max-sm:top-2.5 max-sm:right-2.5 max-sm:size-11'
          }
        >
          <Xmark className="size-4" />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const kit = React.useContext(SheetKitContext)
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        kit
          ? 'flex min-h-[52px] shrink-0 flex-col justify-center gap-0.5 py-2 pr-12 pl-5 max-lg:mb-4 max-lg:min-h-14 max-lg:border-b max-lg:border-border max-lg:pr-3 max-lg:pl-[58px]'
          : 'flex flex-col gap-1.5 p-4',
        className,
      )}
      {...props}
    />
  )
}

/** The kit sheet's scrolling body: 20px sides, 16px between blocks. */
function SheetBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-body"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-5',
        className,
      )}
      {...props}
    />
  )
}

/** Kit footer: `Esc` hint at the left on desktop, actions at the right. */
function SheetFooter({
  className,
  children,
  ...props
}: React.ComponentProps<'div'>) {
  const kit = React.useContext(SheetKitContext)
  if (!kit) {
    return (
      <div
        data-slot="sheet-footer"
        className={cn('mt-auto flex flex-col gap-2 p-4', className)}
        {...props}
      >
        {children}
      </div>
    )
  }
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        'border-border flex shrink-0 items-center justify-end gap-2 border-t px-4 py-3 lg:[&_[data-slot=button]]:h-7 lg:[&_[data-slot=button]]:px-2.5 max-lg:[&>[data-slot=button]]:flex-1 max-lg:[&_[data-slot=button]]:h-10',
        className,
      )}
      {...props}
    >
      <kbd className="text-muted-foreground mr-auto rounded-[4px] bg-[var(--wash)] px-[5px] py-0.5 font-mono text-xs leading-none max-lg:hidden">
        Esc
      </kbd>
      {children}
    </div>
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        'text-foreground truncate text-[15px] leading-[1.6] font-medium tracking-[-0.011em]',
        className,
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetBody,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
