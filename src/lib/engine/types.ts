export interface CorpusChunk {
  fileId: string;
  filename: string;
  page: number | null;
  heading: string | null;
  isAddendum: boolean;
  addendumSeq: number | null;
  uploadedAt: Date;
  text: string;
}

export interface FieldExtractionResult {
  fieldKey: string;
  fieldLabel: string;
  value: string | null;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  status: 'CONFIRMED' | 'NEEDS_REVIEW' | 'NOT_MENTIONED' | 'CLARIFICATION_REQUIRED';
  supersedes?: {
    value: string;
    sourceFileId: string | null;
    page: number | null;
    clause: string | null;
  };
}

export interface CriterionResult {
  category: string;
  requirementText: string;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  mandatory: boolean;
}

export interface RiskResult {
  description: string;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  riskLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DocumentResult {
  name: string;
  formatSpec: string | null;
  mandatory: boolean;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
}

export interface AnalysisEngine {
  extractFields(corpus: CorpusChunk[]): FieldExtractionResult[];
  detectEligibilityCriteria(corpus: CorpusChunk[]): CriterionResult[];
  detectRisks(corpus: CorpusChunk[]): RiskResult[];
  detectSubmissionDocuments(corpus: CorpusChunk[]): DocumentResult[];
}
