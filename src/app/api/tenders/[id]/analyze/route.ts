import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { buildCorpus, analysisEngine } from '@/lib/engine';
import { persistCriteria, persistDocuments, persistExtractedFields, persistRisks } from '@/lib/engine/persist';
import { syncTenderStatusFromVerdict } from '@/lib/tenderStatus';
import { backfillTenderMetadata } from '@/lib/tenderMetadata';

export const runtime = 'nodejs';

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireRoleOrResponse('REVIEWER', 'Viewers cannot run analysis.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const tender = await db.tender.findUnique({ where: { id: params.id } });
  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  const corpus = await buildCorpus(tender.id);
  if (corpus.length === 0) {
    return NextResponse.json(
      { error: 'No parsed content available yet. Upload and wait for files to finish parsing before analyzing.' },
      { status: 400 }
    );
  }

  const fields = analysisEngine.extractFields(corpus);
  const criteria = analysisEngine.detectEligibilityCriteria(corpus);
  const risks = analysisEngine.detectRisks(corpus);
  const documents = analysisEngine.detectSubmissionDocuments(corpus);

  const [, newCriteria, newRisks, newDocuments] = await Promise.all([
    persistExtractedFields(tender.id, fields),
    persistCriteria(tender.id, criteria),
    persistRisks(tender.id, risks),
    persistDocuments(tender.id, documents)
  ]);

  // Recomputes the verdict and advances Tender.status accordingly (including
  // out of ELIGIBLE/NOT_ELIGIBLE, not just out of SCREENING) so a re-analysis
  // that adds a new mandatory item can never leave a stale ELIGIBLE badge
  // showing. Also recomputes the readyToSubmit gate.
  await syncTenderStatusFromVerdict(tender.id);

  // Fills in the tender number/authority/issue date/estimated value from the
  // fields just extracted, so the user only had to type a title at creation.
  await backfillTenderMetadata(tender.id);

  await recordAudit(db, {
    userId: user.id,
    tenderId: tender.id,
    entityType: 'Tender',
    entityId: tender.id,
    fieldName: 'analyze',
    newValue: `fields=${fields.length}, newCriteria=${newCriteria}, newRisks=${newRisks}, newDocuments=${newDocuments}`
  });

  return NextResponse.json({
    summary: {
      chunksScanned: corpus.length,
      fieldsEvaluated: fields.length,
      criteriaFound: criteria.length,
      newCriteria,
      risksFound: risks.length,
      newRisks,
      documentsFound: documents.length,
      newDocuments
    }
  });
}
