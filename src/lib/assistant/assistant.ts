import { gatherContext } from './retrieval';
import { generateCompletion, OllamaUnavailableError } from './ollamaClient';

export interface AssistantSourceCitation {
  kind: 'internal_document' | 'company_library' | 'tender_field';
  label: string;
  documentName?: string;
  sourceFileId?: string | null;
  page?: number | null;
  clause?: string | null;
  line?: number | null;
  excerpt?: string;
  libraryDocId?: string;
}

export interface AssistantAnswer {
  answer: string;
  sources: AssistantSourceCitation[];
  usedLLM: boolean;
  llmUnavailable?: boolean;
}

const NOT_FOUND_MESSAGE = 'Information not found in the available sources.';

const SYSTEM_PROMPT = `You are a tender-document assistant. Answer ONLY using the "CONTEXT" excerpts provided below -- never invent, assume, or use outside knowledge about tenders, laws, or this specific project. If the context does not actually answer the question, reply with exactly: "${NOT_FOUND_MESSAGE}" and nothing else. Keep answers concise and factual. Do not add a citations list yourself -- the application shows citations separately.`;

function buildPrompt(question: string, contextText: string): string {
  return `${SYSTEM_PROMPT}\n\nCONTEXT:\n${contextText}\n\nQUESTION: ${question}\n\nANSWER:`;
}

export async function answerQuestion(tenderId: string, question: string): Promise<AssistantAnswer> {
  const context = await gatherContext(tenderId, question);

  // Fast, zero-hallucination path: the question matches a field this system
  // already extracted (with a citation) during analysis -- answer directly
  // from that instead of routing a well-known fact through an LLM at all.
  if (context.directField && context.directField.status !== 'NOT_MENTIONED' && context.directField.value) {
    const f = context.directField;
    const citation: AssistantSourceCitation = {
      kind: 'tender_field',
      label: f.fieldLabel,
      documentName: f.filename ?? undefined,
      sourceFileId: f.sourceFileId,
      page: f.page,
      clause: f.clause,
      line: f.line
    };
    const conflictNote = f.status === 'CLARIFICATION_REQUIRED' ? ' (Note: this system detected conflicting values across documents for this field — see the Screening tab for full details.)' : '';
    return {
      answer: `${f.fieldLabel}: ${f.value}${conflictNote}`,
      sources: [citation],
      usedLLM: false
    };
  }

  const libSources: AssistantSourceCitation[] = context.libraryDocs.map((d) => ({
    kind: 'company_library',
    label: d.label,
    libraryDocId: d.id
  }));

  if (context.chunks.length === 0) {
    if (libSources.length > 0) {
      return {
        answer: `${NOT_FOUND_MESSAGE} However, these Company Library documents look related and may help:`,
        sources: libSources,
        usedLLM: false
      };
    }
    return { answer: NOT_FOUND_MESSAGE, sources: [], usedLLM: false };
  }

  const docSources: AssistantSourceCitation[] = context.chunks.map((c) => ({
    kind: 'internal_document',
    label: c.filename,
    documentName: c.filename,
    sourceFileId: c.fileId,
    page: c.page,
    clause: c.heading,
    excerpt: c.text.length > 400 ? `${c.text.slice(0, 400).trim()}…` : c.text
  }));

  const contextText = context.chunks
    .map((c, i) => `[${i + 1}] (${c.filename}${c.page ? `, p.${c.page}` : ''}${c.heading ? `, ${c.heading}` : ''})\n${c.text.slice(0, 1500)}`)
    .join('\n\n');

  try {
    const raw = await generateCompletion(buildPrompt(question, contextText));
    const notFound = raw.trim().toLowerCase().startsWith('information not found');
    return {
      answer: notFound ? NOT_FOUND_MESSAGE : raw,
      sources: notFound ? [] : [...docSources, ...libSources],
      usedLLM: true
    };
  } catch (err) {
    if (err instanceof OllamaUnavailableError) {
      // Degrade gracefully: the keyword search itself still found candidate
      // material even though the local model couldn't summarize it -- show
      // the raw citations rather than failing the request outright.
      return {
        answer: 'The AI Assistant model is not available right now, but these passages from the tender documents matched your question:',
        sources: [...docSources, ...libSources],
        usedLLM: false,
        llmUnavailable: true
      };
    }
    throw err;
  }
}
