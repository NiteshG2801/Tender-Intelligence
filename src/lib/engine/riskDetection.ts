import { extractExcerpt, findKeywordHit, normalizeValue } from './textUtils';
import type { CorpusChunk, RiskResult } from './types';

interface RiskPattern {
  description: string;
  keywords: string[];
  level: RiskResult['riskLevel'];
}

const RISK_PATTERNS: RiskPattern[] = [
  { description: 'Blacklisting / debarment clause present — non-compliance risk is severe and can end future eligibility.', keywords: ['blacklist', 'debarred', 'debarment'], level: 'CRITICAL' },
  { description: 'Broad or uncapped damages exposure clause present.', keywords: ['consequential damages', 'special damages', 'indirect damages'], level: 'CRITICAL' },
  { description: 'One-sided or discretionary termination clause — review exposure if invoked by the employer.', keywords: ['termination for convenience', 'terminate at its sole discretion', 'termination without cause'], level: 'HIGH' },
  { description: 'Performance security forfeiture clause present.', keywords: ['forfeiture of performance security', 'performance security shall be forfeited', 'security may be forfeited'], level: 'HIGH' },
  { description: 'Liquidated damages clause present — verify the cap %, per-day/week rate and applicability triggers.', keywords: ['liquidated damages'], level: 'MEDIUM' },
  { description: 'Indemnity clause present — check whether liability is capped.', keywords: ['indemnify', 'indemnity'], level: 'MEDIUM' },
  { description: 'Unbalanced-pricing / arithmetic-correction rule present — pricing strategy must account for this during BOQ preparation.', keywords: ['unbalanced rate', 'arithmetic correction', 'rectification of errors in'], level: 'MEDIUM' },
  { description: 'Dispute resolution clause may limit recourse — review the arbitration venue, rules and any "final and binding" language.', keywords: ['final and binding', "engineer's decision shall be final", 'sole discretion of the employer'], level: 'MEDIUM' },
  { description: 'Defect Liability Period clause present — confirm duration and retained obligations.', keywords: ['defect liability period', 'maintenance period'], level: 'LOW' },
  { description: 'Price adjustment / escalation clause present — verify the formula and base indices used.', keywords: ['price adjustment', 'escalation clause'], level: 'LOW' }
];

export function detectRisks(corpus: CorpusChunk[]): RiskResult[] {
  const results: RiskResult[] = [];
  const seen = new Set<string>();

  for (const pattern of RISK_PATTERNS) {
    for (const chunk of corpus) {
      const hit = findKeywordHit(chunk.text, pattern.keywords);
      if (!hit) continue;

      const excerpt = extractExcerpt(chunk.text, hit.index, hit.keyword.length);
      const dedupeKey = `${pattern.description}::${normalizeValue(excerpt)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        description: pattern.description,
        sourceFileId: chunk.fileId,
        page: chunk.page,
        clause: chunk.heading ?? excerpt.slice(0, 120),
        riskLevel: pattern.level
      });
      break; // one citation per risk pattern is enough; avoid flooding the register with repeats
    }
  }

  return results;
}
