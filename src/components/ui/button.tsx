import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import * as Slot from '@radix-ui/react-slot'

const variants = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
  muted: 'bg-muted hover:bg-accent hover:text-accent-foreground',
  ghost: 'hover:bg-accent hover:text-accent-foreground',
}

export function Button({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: ComponentProps<'button'> & {
  variant?: keyof typeof variants
  asChild?: boolean
}) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-md whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        variants[variant],
        className,
      )}
      {...props}
    />
  )
}
