import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { buildCorpus, analysisEngine } from '@/lib/engine';
import { persistCriteria, persistDocuments, persistExtractedFields, persistRisks } from '@/lib/engine/persist';
import { recomputeReadyToSubmit } from '@/lib/readyToSubmit';

export const runtime = 'nodejs';

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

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

  await persistExtractedFields(tender.id, fields);
  const newCriteria = await persistCriteria(tender.id, criteria);
  const newRisks = await persistRisks(tender.id, risks);
  const newDocuments = await persistDocuments(tender.id, documents);

  if (tender.status === 'SCREENING') {
    await db.tender.update({ where: { id: tender.id }, data: { status: 'CHECKLIST_IN_PROGRESS' } });
  }

  await recomputeReadyToSubmit(tender.id);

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
