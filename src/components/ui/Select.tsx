import { cn } from '@/lib/cn';
import { forwardRef, type SelectHTMLAttributes } from 'react';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'w-full rounded-xl2 bg-base shadow-pressed-sm px-4 py-2.5 text-sm text-ink',
        'outline-none focus:shadow-pressed focus:ring-2 focus:ring-accent-300',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});
