import { cn } from '@/lib/cn';
import type { ButtonHTMLAttributes } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
};

export function Button({ className, variant = 'secondary', size = 'md', ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'rounded-xl2 font-medium transition-all duration-150 active:shadow-pressed-sm disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'md' ? 'px-5 py-2.5 text-sm' : 'px-3.5 py-1.5 text-xs',
        variant === 'primary' && 'bg-accent-500 text-white shadow-raised-accent hover:bg-accent-600',
        variant === 'secondary' && 'bg-base shadow-raised-sm text-ink hover:shadow-raised',
        variant === 'ghost' && 'bg-transparent text-ink-soft hover:bg-base-dark/50',
        variant === 'danger' && 'bg-base shadow-raised-sm text-status-fail-fg hover:shadow-raised',
        className
      )}
      {...props}
    />
  );
}
