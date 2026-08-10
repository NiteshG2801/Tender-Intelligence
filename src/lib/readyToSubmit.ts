import { db } from '@/lib/db';

/**
 * The single place that decides the "ready to submit" gate (Build Constraint,
 * Section 8): true only if every mandatory eligibility criterion is PASS and
 * every mandatory submission document is READY/SUBMITTED. Call this after
 * any mutation that could change a mandatory criterion/document's status —
 * it is never set directly from the UI.
 *
 * If no mandatory criteria or no mandatory documents have been detected yet,
 * the gate stays false — "nothing to check yet" is not the same as "verified
 * compliant", so it must never read as vacuously ready.
 */
export async function recomputeReadyToSubmit(tenderId: string): Promise<boolean> {
  const [mandatoryCriteria, mandatoryDocs] = await Promise.all([
    db.eligibilityCriterion.findMany({ where: { tenderId, mandatory: true } }),
    db.submissionDocument.findMany({ where: { tenderId, mandatory: true } })
  ]);

  const allCriteriaPass = mandatoryCriteria.length > 0 && mandatoryCriteria.every((c) => c.status === 'PASS');
  const allDocsReady = mandatoryDocs.length > 0 && mandatoryDocs.every((d) => d.status === 'READY' || d.status === 'SUBMITTED');

  const readyToSubmit = allCriteriaPass && allDocsReady;

  await db.tender.update({ where: { id: tenderId }, data: { readyToSubmit } });
  return readyToSubmit;
}
