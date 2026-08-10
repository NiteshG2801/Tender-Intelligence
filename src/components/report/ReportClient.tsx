'use client';

import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

interface RiskCount {
  level: string;
  count: number;
}

const VERDICT_TONE: Record<string, 'pass' | 'fail' | 'conditional'> = {
  ELIGIBLE: 'pass',
  NOT_ELIGIBLE: 'fail',
  INCOMPLETE: 'conditional'
};

const SHEETS = [
  { name: '1. Management Summary', description: 'Tender identity, status, and the ready-to-submit gate at a glance.' },
  { name: '2. Bid/No-Bid Recommendation', description: 'The verdict below, with every open mandatory item listed as a reason — never a bare yes/no.' },
  { name: '3. Eligibility Matrix', description: 'Every criterion, its clause/page citation, evidence on file, and status.' },
  { name: '4. Screening Fields', description: 'Auto-extracted Phase 2 fields with source citations, or "Not mentioned in document".' },
  { name: '5. Risk Register', description: 'Every flagged risk with level, source clause, and mitigation notes.' },
  { name: '6. Document Index', description: 'Every submission document, its required format, mapping and status.' }
];

export function ReportClient({
  tenderId,
  verdict,
  readyToSubmit,
  mandatoryCriteriaTotal,
  mandatoryCriteriaOpen,
  mandatoryDocsTotal,
  mandatoryDocsOpen,
  riskCounts
}: {
  tenderId: string;
  verdict: string;
  readyToSubmit: boolean;
  mandatoryCriteriaTotal: number;
  mandatoryCriteriaOpen: number;
  mandatoryDocsTotal: number;
  mandatoryDocsOpen: number;
  riskCounts: RiskCount[];
}) {
  return (
    <div className="space-y-6">
      <Card padding="md">
        <div className="flex items-center gap-3 mb-3">
          <Badge tone={VERDICT_TONE[verdict] ?? 'conditional'} className="text-sm px-4 py-1.5">
            {verdict.replace(/_/g, ' ')}
          </Badge>
          <Badge tone={readyToSubmit ? 'pass' : 'unknown'}>{readyToSubmit ? 'READY TO SUBMIT GATE MET' : 'NOT A SUBMISSION CLEARANCE YET'}</Badge>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-ink-soft">
          <div>
            <p className="text-ink-faint">Mandatory criteria</p>
            <p className="text-sm text-ink font-medium">{mandatoryCriteriaTotal - mandatoryCriteriaOpen} / {mandatoryCriteriaTotal} passed</p>
          </div>
          <div>
            <p className="text-ink-faint">Mandatory documents</p>
            <p className="text-sm text-ink font-medium">{mandatoryDocsTotal - mandatoryDocsOpen} / {mandatoryDocsTotal} ready</p>
          </div>
          {riskCounts.map((r) => (
            <div key={r.level}>
              <p className="text-ink-faint">{r.level} risks</p>
              <p className="text-sm text-ink font-medium">{r.count}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        <p className="text-sm font-semibold text-ink-soft uppercase tracking-wide">Workbook contents</p>
        {SHEETS.map((s) => (
          <Card key={s.name} padding="md">
            <p className="text-sm font-medium text-ink">{s.name}</p>
            <p className="text-xs text-ink-soft">{s.description}</p>
          </Card>
        ))}
        {(mandatoryCriteriaOpen > 0 || mandatoryDocsOpen > 0) && (
          <Card padding="md">
            <p className="text-sm font-medium text-ink">7. Outstanding Items</p>
            <p className="text-xs text-ink-soft">
              Included automatically because {mandatoryCriteriaOpen + mandatoryDocsOpen} mandatory item(s) are still open — this sheet
              explicitly lists what remains, since this report is not a "ready to submit" clearance until every mandatory item is
              independently verified with evidence attached.
            </p>
          </Card>
        )}
      </div>

      <a
        href={`/api/tenders/${tenderId}/report`}
        className="inline-flex items-center rounded-xl2 bg-accent-500 text-white shadow-raised-accent hover:bg-accent-600 px-6 py-3 text-sm font-medium transition-all"
      >
        Download Excel Report
      </a>
    </div>
  );
}
