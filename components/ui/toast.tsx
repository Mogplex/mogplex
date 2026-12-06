'use client'

import * as React from 'react'
import * as ToastPrimitives from '@radix-ui/react-toast'
import { cva, type VariantProps } from 'class-variance-authority'
import {
  CheckCircle,
  InfoCircle,
  WarningCircle,
  Xmark,
  XmarkCircle,
} from 'iconoir-react'

import { cn } from '@/lib/utils'

const ToastProvider = ToastPrimitives.Provider

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Viewport
    ref={ref}
    data-slot="toast-viewport"
    className={cn(
      // Board kit.css `.toasts`: a 360px stack 16px in from the pane's right
      // edge and 40px up from its bottom, clear of the status bar. The desktop
      // pane is inset 8px from the window, so the cards sit 24px and 48px in;
      // on a phone the pane is the screen (12px insets, 48px up). The viewport
      // scrolls, and a scroll container clips its children's shadows, so it
      // keeps 8px of padding for the float shadow and its offsets are 8px
      // tighter than the cards'. In Control the toaster passes a measured top
      // and max height instead, so the stack clears the task toolbar and the
      // composer.
      'group/viewport pointer-events-none fixed right-4 bottom-10 z-[100] flex max-h-[min(50dvh,calc(100dvh-6rem))] w-[min(376px,calc(100vw-16px))] flex-col gap-2 overflow-y-auto overscroll-y-contain p-2 max-lg:right-1 max-lg:bottom-[calc(env(safe-area-inset-bottom)+40px)] max-lg:left-1 max-lg:w-auto data-[compact]:left-auto data-[compact]:right-1 data-[compact]:w-[min(376px,calc(100vw-8px))]',
      className,
    )}
    {...props}
  />
))
ToastViewport.displayName = ToastPrimitives.Viewport.displayName

/**
 * Board kit.css `.toast`: a 44px row on the neutral float surface with the
 * float shadow and no border or accent bar. Status lives in the 14px icon
 * (green done, blue info, amber warning, red failure) plus its screen-reader
 * label, never in the surface.
 */
const toastVariants = cva(
  'group pointer-events-auto relative flex min-h-11 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-[10px] bg-popover py-1.5 pr-1.5 pl-3 text-sm text-secondary-foreground shadow-[var(--shadow-float)] transition-[transform,opacity] duration-200 ease-out data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-right-2 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-right-2 data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none data-[swipe=end]:motion-reduce:animate-none motion-reduce:transition-none',
  {
    variants: {
      variant: {
        default: '',
        success: '',
        info: '',
        warning: '',
        destructive: '',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

type ToastVariant = NonNullable<VariantProps<typeof toastVariants>['variant']>

const toastIcons: Record<
  ToastVariant,
  {
    Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
    label: string
    className: string
  } | null
> = {
  // Board status tokens (`--ok` and friends live under the app shell); the
  // fallbacks are the board's own values for toasts shown outside it.
  default: null,
  success: {
    Icon: CheckCircle,
    label: 'Success',
    className: 'text-[var(--ok,#16a34a)] dark:text-[var(--ok,#4cb782)]',
  },
  info: {
    Icon: InfoCircle,
    label: 'Info',
    className: 'text-[var(--info,#2563eb)] dark:text-[var(--info,#6e9fff)]',
  },
  // The light warn yellow sits just under 3:1 on white; a touch of ink lifts it.
  warning: {
    Icon: WarningCircle,
    label: 'Warning',
    className:
      'text-[color-mix(in_oklch,var(--warn,#ca8a04)_85%,var(--foreground))] dark:text-[var(--warn,#f0bf00)]',
  },
  destructive: {
    Icon: XmarkCircle,
    label: 'Error',
    className: 'text-[var(--bad,#dc2626)] dark:text-[var(--bad,#eb5757)]',
  },
}

/** 14px status icon for a toast variant. Renders nothing for `default`. */
function ToastIcon({ variant }: { variant?: ToastVariant | null }) {
  const entry = toastIcons[variant ?? 'default']
  if (!entry) return null
  const { Icon, label, className } = entry
  return (
    <span className="shrink-0 self-center">
      <Icon aria-hidden="true" className={cn('size-3.5', className)} strokeWidth={1.8} />
      <span className="sr-only">{label}:</span>
    </span>
  )
}

const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> &
    VariantProps<typeof toastVariants>
>(({ className, variant, type, style, ...props }, ref) => {
  return (
    <ToastPrimitives.Root
      ref={ref}
      // Failures interrupt assistive tech; routine updates and warnings wait.
      type={type ?? (variant === 'destructive' ? 'foreground' : 'background')}
      data-variant={variant ?? 'default'}
      className={cn(toastVariants({ variant }), 'group-data-[compact]/viewport:py-0', className)}
      // Let stacked cards scroll vertically while Radix handles horizontal swipes.
      style={{ touchAction: 'pan-y', ...style }}
      {...props}
    />
  )
})
Toast.displayName = ToastPrimitives.Root.displayName

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    className={cn(
      // A text action ("View"): 500 weight on text-1, 28px tall, 44px on a phone.
      'inline-flex h-7 shrink-0 items-center justify-center self-center rounded-md px-1.5 text-sm font-medium text-foreground transition-colors outline-none hover:bg-[var(--wash,rgb(18_24_38_/_4%))] dark:hover:bg-[var(--wash,rgb(255_255_255_/_4%))] focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 max-lg:h-11 max-lg:min-w-11 group-data-[compact]/viewport:h-11 group-data-[compact]/viewport:min-w-11',
      className,
    )}
    {...props}
  />
))
ToastAction.displayName = ToastPrimitives.Action.displayName

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    aria-label="Dismiss notification"
    className={cn(
      'inline-flex size-7 shrink-0 items-center justify-center self-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-[var(--wash,rgb(18_24_38_/_4%))] dark:hover:bg-[var(--wash,rgb(255_255_255_/_4%))] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none max-lg:size-11 group-data-[compact]/viewport:size-11',
      className,
    )}
    toast-close=""
    {...props}
  >
    <Xmark aria-hidden="true" className="h-4 w-4" />
  </ToastPrimitives.Close>
))
ToastClose.displayName = ToastPrimitives.Close.displayName

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title
    ref={ref}
    data-slot="toast-title"
    className={cn('inline font-medium text-foreground [overflow-wrap:anywhere]', className)}
    {...props}
  />
))
ToastTitle.displayName = ToastPrimitives.Title.displayName

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    data-slot="toast-description"
    className={cn('inline text-secondary-foreground [overflow-wrap:anywhere]', className)}
    {...props}
  />
))
ToastDescription.displayName = ToastPrimitives.Description.displayName

type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>

type ToastActionElement = React.ReactElement<typeof ToastAction>

export {
  type ToastProps,
  type ToastActionElement,
  type ToastVariant,
  toastVariants,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastIcon,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
}
