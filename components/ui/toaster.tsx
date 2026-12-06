'use client'

import { useToast } from '@/hooks/use-toast'
import { useToastViewport } from '@/hooks/use-toast-viewport'
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastIcon,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast'

export function Toaster() {
  const { toasts } = useToast()
  const viewport = useToastViewport(toasts.length > 0)

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, variant, ...props }) {
        return (
          <Toast key={id} variant={variant} {...props}>
            <ToastIcon variant={variant} />
            {/* Board: bold lead and text run on one line and wrap together. */}
            <div tabIndex={viewport?.compact ? 0 : undefined} role={viewport?.compact ? 'region' : undefined} aria-label={viewport?.compact ? 'Notification details' : undefined} className="min-w-0 flex-1 py-1 leading-5 group-data-[compact]/viewport:max-h-11 group-data-[compact]/viewport:overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring">
              {title && <ToastTitle>{title}</ToastTitle>}
              {title && description ? ' ' : null}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport style={viewport ? { top: viewport.top, bottom: 'auto', maxHeight: viewport.maxHeight } : undefined} data-compact={viewport?.compact ? '' : undefined} />
    </ToastProvider>
  )
}
