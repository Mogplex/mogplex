'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { NavArrowLeft, Xmark } from 'iconoir-react'

import {
  OVERLAY_BACK,
  OVERLAY_CLOSE,
  OVERLAY_CLOSE_CUSTOM,
  OVERLAY_FOOTER,
  OVERLAY_PHONE_FULLSCREEN,
  OVERLAY_TITLE_ROW,
  OVERLAY_TITLE_WITH_BACK,
  OVERLAY_TITLE_WITHOUT_BACK,
} from '@/components/ui/overlay-layout'
import { cn } from '@/lib/utils'

/**
 * `kit`: the board layout. DialogHeader dissolves, DialogTitle becomes the head
 * row, the description and fields form the body, DialogFooter is the bar.
 * `custom`: the call site draws its own head and padding; only the phone
 * full-screen frame and the close control come from here.
 */
type DialogLayout = 'kit' | 'custom'

const DialogLayoutContext = React.createContext<{
  layout: DialogLayout
  hasBack: boolean
}>({ layout: 'custom', hasBack: false })

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-overlay',
        className,
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  layout = 'kit',
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  layout?: DialogLayout
}) {
  const kit = layout === 'kit'
  const context = React.useMemo(
    () => ({ layout, hasBack: kit && showCloseButton }),
    [kit, layout, showCloseButton],
  )
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-layout={layout}
        className={cn(
          // Floating 440px surface with the float shadow (ring included), widened
          // per call site with sm:max-w-*. Below 1024px it is full-screen.
          // The surface is a variable so the sticky head and footer bars match a
          // call site that sets its own (`[--overlay-bg:var(--ink-900)]`).
          '[--overlay-bg:var(--popover)] bg-(--overlay-bg) text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 flex h-dvh w-full flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-0 pb-5 duration-200 sm:inset-auto sm:top-[50%] sm:left-[50%] sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:max-w-[440px] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-xl sm:shadow-[var(--shadow-float)] lg:data-[state=closed]:zoom-out-95 lg:data-[state=open]:zoom-in-95',
          className,
          OVERLAY_PHONE_FULLSCREEN,
        )}
        {...props}
      >
        <DialogLayoutContext.Provider value={context}>
          {children}
        </DialogLayoutContext.Provider>
        {showCloseButton && kit ? (
          <DialogPrimitive.Close data-slot="dialog-back" className={OVERLAY_BACK}>
            <NavArrowLeft />
            <span className="sr-only">Back</span>
          </DialogPrimitive.Close>
        ) : null}
        {showCloseButton ? (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className={kit ? OVERLAY_CLOSE : OVERLAY_CLOSE_CUSTOM}
          >
            <Xmark />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const { layout } = React.useContext(DialogLayoutContext)
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        layout === 'kit'
          ? 'contents'
          : 'flex flex-col gap-2 text-center sm:text-left',
        className,
      )}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  const { layout } = React.useContext(DialogLayoutContext)
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        layout === 'kit'
          ? OVERLAY_FOOTER
          : 'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  const { layout, hasBack } = React.useContext(DialogLayoutContext)
  // A visually hidden title is not the head row.
  const kit = layout === 'kit' && !className?.includes('sr-only')
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        kit
          ? cn(
              OVERLAY_TITLE_ROW,
              hasBack ? OVERLAY_TITLE_WITH_BACK : OVERLAY_TITLE_WITHOUT_BACK,
            )
          : 'text-foreground text-base leading-snug font-medium',
        className,
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
