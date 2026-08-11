import { db } from '@/lib/db';
import { FIELD_PATTERNS } from '@/lib/engine/fieldPatterns';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'what', 'when', 'where', 'who', 'which', 'how',
  'does', 'do', 'did', 'this', 'that', 'these', 'those', 'for', 'of', 'in', 'on', 'to', 'and', 'or',
  'be', 'it', 'its', 'as', 'at', 'by', 'with', 'from', 'has', 'have', 'had', 'can', 'i', 'we', 'you'
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

export interface RetrievedChunk {
  fileId: string;
  filename: string;
  page: number | null;
  heading: string | null;
  text: string;
  score: number;
}

export interface RetrievedLibraryDoc {
  id: string;
  label: string;
  docType: string;
}

export interface AssistantContext {
  directField: {
    fieldLabel: string;
    value: string | null;
    status: string;
    sourceFileId: string | null;
    filename: string | null;
    page: number | null;
    clause: string | null;
    line: number | null;
  } | null;
  chunks: RetrievedChunk[];
  libraryDocs: RetrievedLibraryDoc[];
}

/**
 * Matches the question directly against a known screening/technical field
 * (by label or synonym word overlap) so common questions like "what is the
 * EMD" or "who is the issuing authority" get an instant, zero-hallucination
 * answer straight from already-extracted, cited data instead of going
 * through the LLM at all.
 */
async function findDirectField(tenderId: string, questionTokens: Set<string>) {
  let best: { key: string; label: string; score: number } | null = null;

  for (const pattern of FIELD_PATTERNS) {
    const candidateWords = [pattern.label, ...pattern.synonyms].join(' ');
    const candidateTokens = tokenize(candidateWords);
    const overlap = candidateTokens.filter((t) => questionTokens.has(t)).length;
    if (overlap > 0 && (!best || overlap > best.score)) {
      best = { key: pattern.key, label: pattern.label, score: overlap };
    }
  }

  if (!best || best.score < 1) return null;

  const field = await db.extractedField.findFirst({
    where: { tenderId, fieldKey: best.key, supersededById: null },
    include: { sourceFile: true }
  });
  if (!field) return null;

  return {
    fieldLabel: field.fieldLabel,
    value: field.value,
    status: field.status,
    sourceFileId: field.sourceFile?.id ?? null,
    filename: field.sourceFile?.filename ?? null,
    page: field.page,
    clause: field.clause,
    line: field.line
  };
}

async function findRelevantChunks(tenderId: string, questionTokens: Set<string>, limit = 5): Promise<RetrievedChunk[]> {
  const files = await db.tenderFile.findMany({
    where: { tenderId, parseStatus: 'PARSED' },
    include: { sections: true }
  });

  const scored: RetrievedChunk[] = [];
  for (const file of files) {
    for (const section of file.sections) {
      if (!section.text.trim()) continue;
      const sectionTokens = tokenize(section.text);
      let score = 0;
      for (const t of sectionTokens) {
        if (questionTokens.has(t)) score++;
      }
      if (score > 0) {
        scored.push({ fileId: file.id, filename: file.filename, page: section.pageNumber, heading: section.heading, text: section.text, score });
      }
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

async function findLibraryMatches(questionTokens: Set<string>, limit = 3): Promise<RetrievedLibraryDoc[]> {
  const docs = await db.companyDocumentLibrary.findMany();
  const scored = docs
    .map((d) => {
      const tokens = tokenize(`${d.label} ${d.docType}`);
      const score = tokens.filter((t) => questionTokens.has(t)).length;
      return { doc: d, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map((s) => ({ id: s.doc.id, label: s.doc.label, docType: s.doc.docType }));
}

export async function gatherContext(tenderId: string, question: string): Promise<AssistantContext> {
  const questionTokens = new Set(tokenize(question));

  const [directField, chunks, libraryDocs] = await Promise.all([
    findDirectField(tenderId, questionTokens),
    findRelevantChunks(tenderId, questionTokens),
    findLibraryMatches(questionTokens)
  ]);

  return { directField, chunks, libraryDocs };
}
