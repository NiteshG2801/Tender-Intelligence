import { FIELD_PATTERNS, type FieldPattern } from './fieldPatterns';
import { boundToSentence, extractExcerpt, getLineNumber, normalizeValue } from './textUtils';
import type { CorpusChunk, FieldExtractionResult } from './types';

interface RawMatch {
  value: string;
  chunk: CorpusChunk;
  matchIndex: number;
}

function findMatches(pattern: FieldPattern, corpus: CorpusChunk[]): RawMatch[] {
  const matches: RawMatch[] = [];

  for (const chunk of corpus) {
    const lower = chunk.text.toLowerCase();
    for (const syn of pattern.synonyms) {
      const idx = lower.indexOf(syn.toLowerCase());
      if (idx === -1) continue;

      let value: string | null = null;
      if (pattern.mode === 'clause') {
        value = extractExcerpt(chunk.text, idx, syn.length);
      } else {
        const window = boundToSentence(chunk.text, idx, pattern.lookaheadChars ?? 250);
        const m = pattern.valueRegex ? window.match(pattern.valueRegex) : null;
        value = m ? m[0].trim() : null;
      }

      if (value) {
        matches.push({ value, chunk, matchIndex: idx });
        break; // one match per chunk per field is enough citation-wise
      }
    }
  }

  return matches;
}

function pickLatestAddendum(matches: RawMatch[]): RawMatch {
  return [...matches].sort((a, b) => {
    const seqA = a.chunk.addendumSeq;
    const seqB = b.chunk.addendumSeq;
    // Only compare by sequence number when both addenda actually have one --
    // an addendum/corrigendum filename with no digit (seq undefined) must
    // still be able to win on upload recency, not be forced to lose against
    // any numbered addendum regardless of which was actually issued later.
    if (seqA != null && seqB != null && seqA !== seqB) return seqB - seqA;
    return b.chunk.uploadedAt.getTime() - a.chunk.uploadedAt.getTime();
  })[0];
}

export function extractFields(corpus: CorpusChunk[]): FieldExtractionResult[] {
  const results: FieldExtractionResult[] = [];

  for (const pattern of FIELD_PATTERNS) {
    const allMatches = findMatches(pattern, corpus);
    const baseMatches = allMatches.filter((m) => !m.chunk.isAddendum);
    const addendumMatches = allMatches.filter((m) => m.chunk.isAddendum);

    if (allMatches.length === 0) {
      results.push({
        fieldKey: pattern.key,
        fieldLabel: pattern.label,
        value: null,
        sourceFileId: null,
        page: null,
        clause: null,
        line: null,
        status: 'NOT_MENTIONED'
      });
      continue;
    }

    if (addendumMatches.length > 0) {
      const winner = pickLatestAddendum(addendumMatches);
      const priorCandidates = [...baseMatches, ...addendumMatches.filter((m) => m !== winner)];
      const supersededPrior = priorCandidates.find((m) => normalizeValue(m.value) !== normalizeValue(winner.value));

      results.push({
        fieldKey: pattern.key,
        fieldLabel: pattern.label,
        value: winner.value,
        sourceFileId: winner.chunk.fileId,
        page: winner.chunk.page,
        clause: winner.chunk.heading,
        line: getLineNumber(winner.chunk.text, winner.matchIndex),
        status: 'CONFIRMED',
        supersedes: supersededPrior
          ? {
              value: supersededPrior.value,
              sourceFileId: supersededPrior.chunk.fileId,
              page: supersededPrior.chunk.page,
              clause: supersededPrior.chunk.heading
            }
          : undefined
      });
      continue;
    }

    const distinctValues = new Set(baseMatches.map((m) => normalizeValue(m.value)));
    if (distinctValues.size > 1) {
      const distinctMatches = baseMatches.filter(
        (m, i, arr) => arr.findIndex((o) => normalizeValue(o.value) === normalizeValue(m.value)) === i
      );

      results.push({
        fieldKey: pattern.key,
        fieldLabel: pattern.label,
        value: null,
        sourceFileId: baseMatches[0].chunk.fileId,
        page: baseMatches[0].chunk.page,
        clause: baseMatches[0].chunk.heading,
        line: getLineNumber(baseMatches[0].chunk.text, baseMatches[0].matchIndex),
        status: 'CLARIFICATION_REQUIRED',
        conflicts: distinctMatches.map((m) => ({
          value: m.value,
          filename: m.chunk.filename,
          sourceFileId: m.chunk.fileId,
          page: m.chunk.page,
          clause: m.chunk.heading,
          line: getLineNumber(m.chunk.text, m.matchIndex)
        }))
      });
      continue;
    }

    const first = baseMatches[0];
    results.push({
      fieldKey: pattern.key,
      fieldLabel: pattern.label,
      value: first.value,
      sourceFileId: first.chunk.fileId,
      page: first.chunk.page,
      clause: first.chunk.heading,
      line: getLineNumber(first.chunk.text, first.matchIndex),
      status: 'CONFIRMED'
    });
  }

  return results;
}
