import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes, type LabelHTMLAttributes, type TextareaHTMLAttributes } from 'react';

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'w-full rounded-xl2 bg-base shadow-pressed-sm px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint',
        'outline-none focus:shadow-pressed focus:ring-2 focus:ring-accent-300',
        className
      )}
      {...props}
    />
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-xl2 bg-base shadow-pressed-sm px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint',
        'outline-none focus:shadow-pressed focus:ring-2 focus:ring-accent-300',
        className
      )}
      {...props}
    />
  );
});

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('block text-xs font-semibold text-ink-soft mb-1.5 tracking-wide uppercase', className)} {...props} />;
}
