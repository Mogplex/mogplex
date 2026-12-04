import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Pills at 32 (default), 28 (sm) and 40 (lg). The primary is the inverted pill,
// one per view; secondary is a wash with a hairline ring; ghost is text only.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-sm leading-none font-medium whitespace-nowrap transition-[background-color,color,opacity,box-shadow] duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:outline-1 aria-invalid:outline-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[var(--shadow-btn)] hover:opacity-90 active:opacity-80",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[var(--shadow-btn)] hover:opacity-90 active:opacity-80",
        outline:
          "bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--line)] hover:bg-border active:bg-border",
        secondary:
          "bg-secondary text-foreground shadow-[inset_0_0_0_1px_var(--btn-secondary-ring)] hover:bg-border active:bg-border",
        ghost:
          "text-muted-foreground hover:bg-muted hover:text-foreground active:bg-muted",
        link: "text-foreground underline-offset-4 hover:underline active:opacity-80",
      },
      size: {
        default: "h-8 px-3 has-[>svg]:px-2.5",
        sm: "h-7 px-2.5 text-sm has-[>svg]:px-2",
        lg: "h-10 px-4.5 text-base has-[>svg]:px-4",
        icon: "size-8",
        "icon-sm": "size-7",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
