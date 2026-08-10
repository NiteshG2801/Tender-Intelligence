import { cn } from '@/lib/cn';

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn('h-3 w-full rounded-full bg-base shadow-pressed-sm overflow-hidden', className)}>
      <div
        className="h-full rounded-full bg-accent-500 transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
