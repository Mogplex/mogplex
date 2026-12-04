import * as React from 'react'

import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 32px field on the main surface with an inset hairline; 40px under 1024.
        'file:text-foreground placeholder:text-[var(--text-4)] text-foreground bg-input flex h-10 w-full min-w-0 items-center rounded-lg border-0 px-2.5 py-1 text-sm shadow-[inset_0_0_0_1px_var(--line)] transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 lg:h-8',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
        'aria-invalid:shadow-[inset_0_0_0_1px_var(--destructive)]',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
