'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ExtractedFieldsView, type FieldRow } from '@/components/fields/ExtractedFieldsView';
import type { VerdictResult } from '@/lib/verdict';

export function TechnicalReviewClient({
  tenderId,
  verdict,
  fields,
  canEdit
}: {
  tenderId: string;
  verdict: VerdictResult;
  fields: FieldRow[];
  canEdit: boolean;
}) {
  const [proceeded, setProceeded] = useState(verdict.verdict === 'ELIGIBLE');

  if (!proceeded) {
    return (
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center gap-3">
          <Badge tone={verdict.verdict === 'NOT_ELIGIBLE' ? 'fail' : 'conditional'} className="text-sm px-4 py-1.5">
            {verdict.verdict.replace(/_/g, ' ')}
          </Badge>
          <p className="text-sm text-ink-soft">Eligibility hasn't been confirmed for this tender yet.</p>
        </div>
        <p className="text-sm text-ink-soft">
          The technical &amp; commercial review is normally opened once the eligibility checklist passes. You can still
          continue if you want to review the tender's technical terms early — nothing here affects the eligibility verdict.
        </p>
        <Button variant="primary" onClick={() => setProceeded(true)}>
          Proceed anyway
        </Button>
      </Card>
    );
  }

  return <ExtractedFieldsView tenderId={tenderId} fields={fields} canEdit={canEdit} />;
}
