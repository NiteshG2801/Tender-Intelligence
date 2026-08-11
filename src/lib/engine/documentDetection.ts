import { classifyMandatory, extractExcerpt, getLineNumber, normalizeValue } from './textUtils';
import type { CorpusChunk, DocumentResult } from './types';

// Matches things like "Form A-1", "Annexure IV", "Schedule 3", "Proforma B".
const DOC_REF_REGEX = /\b(Form|Annexure|Schedule|Appendix|Proforma)[\s.-]*([A-Z]{0,3}[-.]?\d{0,3}[A-Z]?)\b/g;

const FORMAT_HINTS = [
  'notarized',
  'notarised',
  'stamp paper',
  'original',
  'self-certified',
  'self certified',
  'on letterhead',
  'duly signed',
  'attested',
  'certified copy'
];

function findFormatSpec(excerpt: string): string | null {
  const lower = excerpt.toLowerCase();
  const hints = FORMAT_HINTS.filter((h) => lower.includes(h));
  return hints.length ? hints.join(', ') : null;
}

export function detectSubmissionDocuments(corpus: CorpusChunk[]): DocumentResult[] {
  const results: DocumentResult[] = [];
  const seen = new Set<string>();

  for (const chunk of corpus) {
    let match: RegExpExecArray | null;
    DOC_REF_REGEX.lastIndex = 0;
    while ((match = DOC_REF_REGEX.exec(chunk.text)) !== null) {
      const ref = match[2] ? `${match[1]} ${match[2]}` : match[1];
      const key = normalizeValue(ref);
      if (seen.has(key)) continue;
      seen.add(key);

      const excerpt = extractExcerpt(chunk.text, match.index, match[0].length);
      results.push({
        name: ref.trim(),
        formatSpec: findFormatSpec(excerpt),
        mandatory: classifyMandatory(excerpt),
        sourceFileId: chunk.fileId,
        page: chunk.page,
        clause: chunk.heading,
        line: getLineNumber(chunk.text, match.index)
      });
    }
  }

  return results;
}
