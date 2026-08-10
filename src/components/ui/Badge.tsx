import { cn } from '@/lib/cn';
import type { HTMLAttributes } from 'react';

export type BadgeTone =
  | 'pass'
  | 'conditional'
  | 'fail'
  | 'unknown'
  | 'clarification'
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'neutral';

const toneClasses: Record<BadgeTone, string> = {
  pass: 'bg-status-pass-bg text-status-pass-fg',
  conditional: 'bg-status-conditional-bg text-status-conditional-fg',
  fail: 'bg-status-fail-bg text-status-fail-fg',
  unknown: 'bg-status-unknown-bg text-status-unknown-fg',
  clarification: 'bg-status-clarification-bg text-status-clarification-fg',
  critical: 'bg-risk-critical-bg text-risk-critical-fg',
  high: 'bg-risk-high-bg text-risk-high-fg',
  medium: 'bg-risk-medium-bg text-risk-medium-fg',
  low: 'bg-risk-low-bg text-risk-low-fg',
  neutral: 'bg-base-dark text-ink-soft'
};

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone };

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide',
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}

const CRITERION_TONE: Record<string, BadgeTone> = {
  PASS: 'pass',
  CONDITIONAL_PASS: 'conditional',
  FAIL: 'fail',
  UNKNOWN: 'unknown',
  CLARIFICATION_REQUIRED: 'clarification'
};

const RISK_TONE: Record<string, BadgeTone> = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low'
};

const DOCUMENT_TONE: Record<string, BadgeTone> = {
  COMPANY_INPUT_REQUIRED: 'unknown',
  IN_PROGRESS: 'conditional',
  READY: 'pass',
  SUBMITTED: 'pass'
};

export function StatusBadge({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ');
  return <Badge tone={CRITERION_TONE[status] ?? 'neutral'}>{label}</Badge>;
}

export function RiskBadge({ level }: { level: string }) {
  return <Badge tone={RISK_TONE[level] ?? 'neutral'}>{level}</Badge>;
}

export function DocumentStatusBadge({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ');
  return <Badge tone={DOCUMENT_TONE[status] ?? 'neutral'}>{label}</Badge>;
}

const TENDER_STATUS_TONE: Record<string, BadgeTone> = {
  SCREENING: 'neutral',
  CHECKLIST_IN_PROGRESS: 'conditional',
  ELIGIBLE: 'pass',
  NOT_ELIGIBLE: 'fail',
  SUBMITTED: 'pass'
};

export function TenderStatusBadge({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ');
  return <Badge tone={TENDER_STATUS_TONE[status] ?? 'neutral'}>{label}</Badge>;
}
