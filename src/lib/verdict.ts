export interface VerdictCriterionInput {
  id: string;
  category: string;
  requirementText: string;
  mandatory: boolean;
  status: string;
}

export interface VerdictResult {
  verdict: 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'INCOMPLETE';
  openMandatoryItems: VerdictCriterionInput[];
  failedMandatoryItems: VerdictCriterionInput[];
  reasons: string[];
}

/**
 * The single source of truth for the eligibility verdict banner and for the
 * Tender.status transition. Never returns ELIGIBLE unless every mandatory
 * criterion is individually PASS — no averaging, no optimistic rounding
 * (spec Section 3 hard rule).
 */
export function computeEligibilityVerdict(criteria: VerdictCriterionInput[]): VerdictResult {
  const mandatory = criteria.filter((c) => c.mandatory);

  if (mandatory.length === 0) {
    return {
      verdict: 'INCOMPLETE',
      openMandatoryItems: [],
      failedMandatoryItems: [],
      reasons: ['No mandatory eligibility criteria have been identified yet — upload tender documents and run analysis, or add criteria manually.']
    };
  }

  const failed = mandatory.filter((c) => c.status === 'FAIL');
  const notPass = mandatory.filter((c) => c.status !== 'PASS');

  if (failed.length > 0) {
    return {
      verdict: 'NOT_ELIGIBLE',
      openMandatoryItems: notPass.filter((c) => c.status !== 'FAIL'),
      failedMandatoryItems: failed,
      reasons: failed.map((c) => `${c.category}: marked FAIL`)
    };
  }

  if (notPass.length > 0) {
    return {
      verdict: 'INCOMPLETE',
      openMandatoryItems: notPass,
      failedMandatoryItems: [],
      reasons: notPass.map((c) => `${c.category} is ${c.status.replace(/_/g, ' ')} — evidence still required`)
    };
  }

  return { verdict: 'ELIGIBLE', openMandatoryItems: [], failedMandatoryItems: [], reasons: [] };
}
