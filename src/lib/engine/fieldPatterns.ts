export type FieldMode = 'value' | 'clause';
export type FieldGroup = 'screening' | 'technical';

export interface FieldPattern {
  key: string;
  label: string;
  group: FieldGroup;
  synonyms: string[];
  mode: FieldMode;
  valueRegex?: RegExp;
  lookaheadChars?: number;
}

const CURRENCY = /(?:INR|Rs\.?|₹)\s?[\d][\d,]*(?:\.\d+)?\s?(?:lakh|lakhs|crore|crores|only)?/i;
const PERCENTAGE = /\d+(?:\.\d+)?\s?%/;
const DATE = /\d{1,2}(?:st|nd|rd|th)?[\s\/\-.]+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|\d{1,2})[\s\/\-.,]+\d{2,4}/i;
const DURATION = /\d+\s?(?:calendar\s+)?(?:days|day|weeks|week|months|month|years|year)/i;

// Tender reference numbers vary too much in format for a label-relative
// capture; instead this matches the self-describing shape most reference
// numbers actually have (letters/digits in 2+ slash/hyphen/dot-separated
// segments, e.g. "NIT/2026/AB/45" or "F.No.12/2026-27") wherever it occurs
// near the label, the same way the CURRENCY/DATE patterns don't need to
// anchor to the label position either.
const REFERENCE_NUMBER = /\b[A-Za-z0-9]+(?:[/\-.][A-Za-z0-9]+){1,6}\b/;

export const FIELD_PATTERNS: FieldPattern[] = [
  // --- Phase 2: screening fields ---
  {
    key: 'tenderNumber',
    label: 'Tender / NIT Number',
    group: 'screening',
    synonyms: ['tender no', 'tender number', 'nit no', 'nit number', 'bid no', 'reference no', 'rfp no', 'e-tender no'],
    mode: 'value',
    valueRegex: REFERENCE_NUMBER,
    lookaheadChars: 150
  },
  {
    key: 'tenderIssueDate',
    label: 'Tender Issue Date',
    group: 'screening',
    synonyms: ['date of issue', 'issued on', 'tender issue date', 'nit issued on', 'date of publication'],
    mode: 'value',
    valueRegex: DATE
  },
  {
    key: 'procuringAuthority',
    label: 'Procuring Authority',
    group: 'screening',
    synonyms: ['procuring authority', 'the employer', 'owner of the project', 'client department'],
    mode: 'clause'
  },
  {
    key: 'projectScope',
    label: 'Project Name / Location / Scope',
    group: 'screening',
    synonyms: ['name of work', 'scope of work', 'name of the project'],
    mode: 'clause'
  },
  {
    key: 'estimatedValue',
    label: 'Estimated Value',
    group: 'screening',
    synonyms: ['estimated cost', 'estimated value of work', 'approximate value of contract', 'contract value', 'estimated contract value'],
    mode: 'value',
    valueRegex: CURRENCY
  },
  {
    key: 'contractType',
    label: 'Contract Type',
    group: 'screening',
    synonyms: ['type of contract', 'contract type', 'item rate contract', 'lump sum contract', 'epc contract'],
    mode: 'clause'
  },
  {
    key: 'completionPeriod',
    label: 'Completion Period',
    group: 'screening',
    synonyms: ['period of completion', 'completion period', 'time for completion', 'contract period'],
    mode: 'value',
    valueRegex: DURATION
  },
  {
    key: 'bidSecurityEmd',
    label: 'Bid Security / EMD',
    group: 'screening',
    synonyms: ['earnest money deposit', 'emd', 'bid security'],
    mode: 'value',
    valueRegex: CURRENCY
  },
  {
    key: 'performanceSecurity',
    label: 'Performance Security',
    group: 'screening',
    synonyms: ['performance security', 'performance guarantee'],
    mode: 'value',
    valueRegex: new RegExp(`(?:${CURRENCY.source})|(?:${PERCENTAGE.source})`, 'i')
  },
  {
    key: 'tenderFee',
    label: 'Tender Fee',
    group: 'screening',
    synonyms: ['tender fee', 'cost of tender document', 'document fee', 'cost of bidding document'],
    mode: 'value',
    valueRegex: CURRENCY
  },
  {
    key: 'preBidMeetingDate',
    label: 'Pre-Bid Meeting Date',
    group: 'screening',
    synonyms: ['pre-bid meeting', 'pre bid conference', 'pre-bid conference'],
    mode: 'value',
    valueRegex: DATE
  },
  {
    key: 'siteVisitDetails',
    label: 'Site Visit Details',
    group: 'screening',
    synonyms: ['site visit'],
    mode: 'clause'
  },
  {
    key: 'clarificationDeadline',
    label: 'Clarification Deadline',
    group: 'screening',
    synonyms: ['last date for seeking clarification', 'clarification deadline', 'queries deadline', 'last date for receipt of queries'],
    mode: 'value',
    valueRegex: DATE
  },
  {
    key: 'submissionDeadline',
    label: 'Bid Submission Deadline',
    group: 'screening',
    synonyms: ['last date for submission', 'bid submission deadline', 'due date for submission', 'deadline for submission of bids', 'last date and time for submission'],
    mode: 'clause'
  },
  {
    key: 'bidValidityPeriod',
    label: 'Bid Validity Period',
    group: 'screening',
    synonyms: ['bid validity', 'validity of bid', 'validity period of bid'],
    mode: 'value',
    valueRegex: DURATION
  },
  {
    key: 'jvConsortiumRules',
    label: 'JV / Consortium Rules',
    group: 'screening',
    synonyms: ['joint venture', 'consortium'],
    mode: 'clause'
  },
  {
    key: 'evaluationMethodology',
    label: 'Evaluation Methodology',
    group: 'screening',
    synonyms: ['evaluation methodology', 'method of evaluation', 'qcbs', 'least cost basis', 'technical and financial evaluation'],
    mode: 'clause'
  },

  // --- Phase 4: technical & commercial review fields ---
  { key: 'scopeExclusions', label: 'Scope Boundaries / Exclusions', group: 'technical', synonyms: ['excluded from scope', 'not included in the scope', 'scope excludes'], mode: 'clause' },
  { key: 'technicalSpecifications', label: 'Technical Specifications', group: 'technical', synonyms: ['technical specification'], mode: 'clause' },
  { key: 'methodologyProgramme', label: 'Methodology / Programme Requirements', group: 'technical', synonyms: ['construction methodology', 'programme of works', 'work programme'], mode: 'clause' },
  { key: 'personnelEquipmentSchedule', label: 'Personnel / Equipment Schedule', group: 'technical', synonyms: ['key personnel', 'list of equipment', 'equipment schedule'], mode: 'clause' },
  { key: 'qualityPlan', label: 'Quality Plan', group: 'technical', synonyms: ['quality assurance plan', 'quality control plan', 'quality plan'], mode: 'clause' },
  { key: 'hseRequirements', label: 'HSE Requirements', group: 'technical', synonyms: ['health, safety and environment', 'hse plan', 'safety plan', 'environment health and safety'], mode: 'clause' },
  { key: 'testingCommissioning', label: 'Testing / Commissioning Requirements', group: 'technical', synonyms: ['testing and commissioning', 'commissioning tests', 'pre-commissioning'], mode: 'clause' },
  { key: 'boqCompleteness', label: 'BOQ Completeness Note', group: 'technical', synonyms: ['bill of quantities', 'schedule of quantities'], mode: 'clause' },
  { key: 'taxesDutiesPriceAdjustment', label: 'Taxes / Duties / Price Adjustment', group: 'technical', synonyms: ['price adjustment', 'escalation clause', 'taxes and duties'], mode: 'clause' },
  { key: 'paymentTermsRetention', label: 'Payment Terms & Retention', group: 'technical', synonyms: ['payment terms', 'retention money', 'running account bill'], mode: 'clause' },
  { key: 'liquidatedDamages', label: 'Liquidated Damages', group: 'technical', synonyms: ['liquidated damages'], mode: 'clause' },
  { key: 'defectLiabilityPeriod', label: 'Defect Liability Period', group: 'technical', synonyms: ['defect liability period', 'maintenance period', 'dlp'], mode: 'value', valueRegex: DURATION },
  { key: 'performanceGuaranteeClause', label: 'Performance Guarantee (contract stage)', group: 'technical', synonyms: ['performance guarantee', 'performance bank guarantee'], mode: 'clause' },
  { key: 'insurance', label: 'Insurance', group: 'technical', synonyms: ["contractor's all risk", 'car policy', 'insurance policy', 'insurance requirements'], mode: 'clause' },
  { key: 'indemnities', label: 'Indemnities', group: 'technical', synonyms: ['indemnify', 'indemnity'], mode: 'clause' },
  { key: 'terminationClauses', label: 'Termination Clauses', group: 'technical', synonyms: ['termination of contract', 'termination for default', 'termination for convenience'], mode: 'clause' },
  { key: 'disputeResolution', label: 'Dispute Resolution Mechanism', group: 'technical', synonyms: ['dispute resolution', 'arbitration and conciliation', 'settlement of disputes'], mode: 'clause' },
  { key: 'unbalancedPricingRules', label: 'Unbalanced-Price / Arithmetic Correction Rules', group: 'technical', synonyms: ['unbalanced rate', 'arithmetic correction', 'rectification of errors in'], mode: 'clause' }
];
