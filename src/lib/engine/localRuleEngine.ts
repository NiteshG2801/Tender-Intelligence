import { extractFields } from './extractFields';
import { detectEligibilityCriteria } from './requirementDetection';
import { detectRisks } from './riskDetection';
import { detectSubmissionDocuments } from './documentDetection';
import type { AnalysisEngine } from './types';

/**
 * Deterministic, local, pattern-matching implementation of AnalysisEngine —
 * no LLM API call, no network dependency. Every output is a direct regex/
 * keyword match against the parsed tender text with a captured citation, so
 * it structurally cannot invent a figure the source document doesn't contain.
 * Swap in an LLM-backed engine later by implementing the same interface.
 */
export const localRuleEngine: AnalysisEngine = {
  extractFields,
  detectEligibilityCriteria,
  detectRisks,
  detectSubmissionDocuments
};
