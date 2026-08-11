import { classifyMandatory, extractExcerpt, findAllKeywordHits, getLineNumber, normalizeValue } from './textUtils';
import type { CorpusChunk, CriterionResult } from './types';

interface Cluster {
  category: string;
  keywords: string[];
}

const CLUSTERS: Cluster[] = [
  { category: 'Legal Status / Registration', keywords: ['certificate of incorporation', 'registration certificate', 'partnership deed', 'legal status of the bidder', 'contractor registration'] },
  { category: 'Contractor Class / Category', keywords: ['contractor class', 'class of contractor', 'category of registration', 'class-i contractor', 'class ii contractor'] },
  { category: 'Similar Work Experience', keywords: ['similar nature of work', 'similar work experience', 'single largest contract', 'aggregate value of works completed', 'experience of having completed'] },
  { category: 'Average Annual Turnover', keywords: ['average annual turnover', 'annual financial turnover', 'minimum annual turnover'] },
  { category: 'Net Worth / Working Capital', keywords: ['net worth', 'working capital', 'liquid assets'] },
  { category: 'Credit Facilities', keywords: ['credit facility', 'line of credit', 'bank credit limit'] },
  { category: 'Profit / Loss Condition', keywords: ['profit and loss', 'positive net worth', 'no loss in the last'] },
  { category: 'Litigation / Arbitration Declaration', keywords: ['pending litigation', 'arbitration proceedings', 'litigation history', 'pending court case'] },
  { category: 'Blacklisting / Debarment Declaration', keywords: ['blacklisted', 'debarred', 'banned from participating'] },
  { category: 'Tax Registrations & Clearances', keywords: ['gst registration', 'pan card', 'income tax clearance', 'tax clearance certificate'] },
  { category: 'Licences / Statutory Approvals', keywords: ['labour licence', 'labor license', 'statutory approval', 'factory licence', 'pollution control clearance'] },
  { category: 'Key Personnel', keywords: ['key personnel', 'qualified staff', 'project manager qualification'] },
  { category: 'Equipment Ownership / Availability', keywords: ['equipment ownership', 'list of equipment', 'machinery deployment', 'own or leased equipment'] },
  { category: 'JV / Consortium Requirements', keywords: ['joint venture agreement', 'consortium partner', 'lead partner of the jv', 'lead member of the joint venture'] },
  { category: 'Local Content Rules', keywords: ['local content', 'make in india', 'domestically manufactured'] },
  { category: 'Quality / Environment / Safety Certification', keywords: ['iso 9001', 'iso 14001', 'ohsas 18001', 'iso 45001', 'quality management system certificate'] }
];

const MAX_ROWS_PER_CATEGORY = 5;

export function detectEligibilityCriteria(corpus: CorpusChunk[]): CriterionResult[] {
  const results: CriterionResult[] = [];

  for (const cluster of CLUSTERS) {
    const seenExcerpts = new Set<string>();
    let count = 0;

    for (const chunk of corpus) {
      if (count >= MAX_ROWS_PER_CATEGORY) break;
      const hits = findAllKeywordHits(chunk.text, cluster.keywords);
      for (const hit of hits) {
        if (count >= MAX_ROWS_PER_CATEGORY) break;
        const excerpt = extractExcerpt(chunk.text, hit.index, hit.keyword.length);
        const key = normalizeValue(excerpt);
        if (seenExcerpts.has(key)) continue;
        seenExcerpts.add(key);
        count++;

        results.push({
          category: cluster.category,
          requirementText: excerpt,
          sourceFileId: chunk.fileId,
          page: chunk.page,
          clause: chunk.heading,
          line: getLineNumber(chunk.text, hit.index),
          mandatory: classifyMandatory(excerpt)
        });
      }
    }
  }

  return results;
}
