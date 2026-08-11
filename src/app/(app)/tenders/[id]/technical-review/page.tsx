import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { FIELD_PATTERNS } from '@/lib/engine/fieldPatterns';
import type { ConflictEvidence } from '@/lib/engine/types';
import { computeEligibilityVerdict } from '@/lib/verdict';
import { TechnicalReviewClient } from '@/components/fields/TechnicalReviewClient';

export default async function TechnicalReviewPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      eligibilityCriteria: true,
      extractedFields: {
        where: { supersededById: null },
        include: { sourceFile: true, supersedes: true },
        orderBy: { fieldKey: 'asc' }
      }
    }
  });
  if (!tender) notFound();

  const verdict = computeEligibilityVerdict(tender.eligibilityCriteria);

  const technicalKeys = new Set(FIELD_PATTERNS.filter((f) => f.group === 'technical').map((f) => f.key));
  const fields = tender.extractedFields
    .filter((f) => technicalKeys.has(f.fieldKey))
    .map((f) => ({
      id: f.id,
      fieldKey: f.fieldKey,
      fieldLabel: f.fieldLabel,
      value: f.value,
      status: f.status,
      sourceFileId: f.sourceFile?.id ?? null,
      sourceFilename: f.sourceFile?.filename ?? null,
      page: f.page,
      clause: f.clause,
      line: f.line,
      conflicts: (f.conflicts as unknown as ConflictEvidence[] | null) ?? null,
      supersedesValue: f.supersedes[0]?.value ?? null
    }));

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <p className="text-xs text-ink-faint">Technical &amp; Commercial Review — Phase 4</p>
      <TechnicalReviewClient tenderId={tender.id} verdict={verdict} fields={fields} canEdit={user.role !== 'VIEWER'} />
    </div>
  );
}
