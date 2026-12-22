import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'min-h-[48px] w-full rounded-2xl border border-[#D2D2D7] bg-white px-4 py-3 text-[16px] text-[#1D1D1F] placeholder:text-[#86868B] transition-colors focus-visible:border-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]/20 disabled:cursor-not-allowed disabled:bg-[#F5F5F7] disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}
