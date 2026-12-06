import { cn } from '@/lib/utils'

/**
 * Board skeleton (`.skel`): a 9px bar of 3px stripes with 2px corners, or the
 * 14px ring that stands in for a status icon (`dot`). Size bars with width
 * classes; it is static, so there is no motion to reduce.
 */
function Skeleton({
  className,
  dot = false,
  ...props
}: React.ComponentProps<'div'> & { dot?: boolean }) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('app-skel', dot && 'app-skel--dot', className)}
      {...props}
    />
  )
}

export { Skeleton }
