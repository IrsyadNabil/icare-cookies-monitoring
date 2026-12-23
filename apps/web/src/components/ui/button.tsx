import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-[#1D1D1F] text-white hover:bg-[#333336]',
        secondary:
          'border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]',
        outline:
          'border border-[#D2D2D7] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]',
        ghost: 'text-[#1D1D1F] hover:bg-[#F5F5F7]',
        destructive: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
      },
      size: {
        default: 'min-h-[48px] px-6 py-2.5',
        sm: 'min-h-[44px] px-4 py-2',
        icon: 'min-h-[44px] min-w-[44px] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { buttonVariants };
