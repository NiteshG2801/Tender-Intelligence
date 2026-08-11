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

export interface ConflictEvidence {
  value: string;
  filename: string;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  line: number | null;
}

export interface FieldExtractionResult {
  fieldKey: string;
  fieldLabel: string;
  value: string | null;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  line: number | null;
  status: 'CONFIRMED' | 'NEEDS_REVIEW' | 'NOT_MENTIONED' | 'CLARIFICATION_REQUIRED';
  conflicts?: ConflictEvidence[];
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
  line: number | null;
  mandatory: boolean;
}

export interface DocumentResult {
  name: string;
  formatSpec: string | null;
  mandatory: boolean;
  sourceFileId: string | null;
  page: number | null;
  clause: string | null;
  line: number | null;
}

export interface AnalysisEngine {
  extractFields(corpus: CorpusChunk[]): FieldExtractionResult[];
  detectEligibilityCriteria(corpus: CorpusChunk[]): CriterionResult[];
  detectSubmissionDocuments(corpus: CorpusChunk[]): DocumentResult[];
}
