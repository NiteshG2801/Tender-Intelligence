import { cn } from '@/lib/cn';
import type { HTMLAttributes } from 'react';

type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: 'raised' | 'pressed' | 'flat';
  padding?: 'sm' | 'md' | 'lg';
};

const paddingMap = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8'
};

export function Card({ className, variant = 'raised', padding = 'md', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl2 bg-base',
        variant === 'raised' && 'shadow-raised',
        variant === 'pressed' && 'shadow-pressed',
        paddingMap[padding],
        className
      )}
      {...props}
    />
  );
}
