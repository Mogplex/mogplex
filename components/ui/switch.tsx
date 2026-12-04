'use client'

import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'

import { cn } from '@/lib/utils'

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // 28×16 toggle: secondary track with a hairline border, inverted when on.
        'peer relative inline-flex h-4 w-7 min-w-7 shrink-0 cursor-pointer items-center rounded-full border border-border bg-secondary p-0.5 outline-none transition-[background-color,border-color] before:absolute before:-inset-1.5 data-[state=checked]:border-switch-on data-[state=checked]:bg-switch-on focus-visible:border-ring motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={
          'pointer-events-none block size-2.5 shrink-0 rounded-full bg-[var(--text-3)] ring-0 transition-colors data-[state=checked]:ml-auto data-[state=checked]:bg-switch-thumb-on motion-reduce:transition-none'
        }
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
