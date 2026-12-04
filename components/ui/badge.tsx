import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  // 24px chip: pill, hairline border, 12px meta text. Status variants color the
  // text only; semantic color never fills a surface.
  'inline-flex h-6 items-center justify-center rounded-full border border-border px-2 text-xs leading-none font-normal w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1.25 [&>svg]:pointer-events-none focus-visible:outline-1 focus-visible:outline-ring transition-[color,background-color] overflow-hidden',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground [a&]:hover:opacity-90',
        secondary:
          'border-transparent bg-muted text-foreground [a&]:hover:bg-secondary',
        destructive: 'border-border text-destructive [a&]:hover:bg-muted',
        outline:
          'text-muted-foreground [a&]:hover:bg-muted [a&]:hover:text-foreground',
        live: 'text-accent-green',
        warn: 'text-accent-amber',
        error: 'text-accent-red',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'span'

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
