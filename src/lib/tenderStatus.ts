import { db } from '@/lib/db';
import { computeEligibilityVerdict, type VerdictResult } from '@/lib/verdict';
import { recomputeReadyToSubmit } from '@/lib/readyToSubmit';

const AUTO_MANAGED_STATUSES = new Set(['SCREENING', 'CHECKLIST_IN_PROGRESS', 'ELIGIBLE', 'NOT_ELIGIBLE']);

/**
 * Recomputes the eligibility verdict from current criteria, updates
 * Tender.status to match (unless the tender has moved past auto-managed
 * states, e.g. SUBMITTED), and recomputes the readyToSubmit gate. Call this
 * after any mutation to an EligibilityCriterion or SubmissionDocument.
 */
export async function syncTenderStatusFromVerdict(tenderId: string): Promise<VerdictResult> {
  const [tender, criteria] = await Promise.all([
    db.tender.findUniqueOrThrow({ where: { id: tenderId } }),
    db.eligibilityCriterion.findMany({ where: { tenderId } })
  ]);

  const verdict = computeEligibilityVerdict(criteria);

  if (AUTO_MANAGED_STATUSES.has(tender.status)) {
    const nextStatus = verdict.verdict === 'ELIGIBLE' ? 'ELIGIBLE' : verdict.verdict === 'NOT_ELIGIBLE' ? 'NOT_ELIGIBLE' : 'CHECKLIST_IN_PROGRESS';
    if (nextStatus !== tender.status) {
      await db.tender.update({ where: { id: tenderId }, data: { status: nextStatus } });
    }
  }

  await recomputeReadyToSubmit(tenderId);

  return verdict;
}
