import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { FIELD_PATTERNS } from '@/lib/engine/fieldPatterns';
import type { ConflictEvidence } from '@/lib/engine/types';
import { ExtractedFieldsView } from '@/components/fields/ExtractedFieldsView';

export default async function ScreeningPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      extractedFields: {
        where: { supersededById: null },
        include: { sourceFile: true, supersedes: true },
        orderBy: { fieldKey: 'asc' }
      }
    }
  });
  if (!tender) notFound();

  const screeningKeys = new Set(FIELD_PATTERNS.filter((f) => f.group === 'screening').map((f) => f.key));
  const fields = tender.extractedFields
    .filter((f) => screeningKeys.has(f.fieldKey))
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
      <p className="text-xs text-ink-faint">
        Screening Summary — Phase 2. Every field below is either auto-detected with a source citation, or marked "Not
        mentioned in document" — nothing is left blank silently, and nothing is invented.
      </p>
      <ExtractedFieldsView tenderId={tender.id} fields={fields} canEdit={user.role !== 'VIEWER'} />
    </div>
  );
}
