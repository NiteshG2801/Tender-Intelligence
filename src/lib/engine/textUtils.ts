export function normalizeValue(v: string): string {
  return v
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/, '')
    .trim();
}

// A '.' immediately followed by a digit is almost always a decimal point
// (e.g. "0.5%", "Rs.100") rather than a sentence end, so it's excluded when
// hunting for real sentence boundaries.
function isRealSentenceBoundary(text: string, periodIndex: number): boolean {
  const next = text[periodIndex + 1];
  return !next || !/\d/.test(next);
}

function findSentenceEndIndex(text: string, fromIndex: number, maxIndex: number): number {
  let idx = text.indexOf('.', fromIndex);
  while (idx !== -1 && idx <= maxIndex) {
    if (isRealSentenceBoundary(text, idx)) return idx;
    idx = text.indexOf('.', idx + 1);
  }
  return -1;
}

function findSentenceStartIndex(text: string, fromIndex: number, minIndex: number): number {
  let idx = text.lastIndexOf('.', fromIndex);
  while (idx !== -1 && idx >= minIndex) {
    if (isRealSentenceBoundary(text, idx)) return idx;
    idx = idx > 0 ? text.lastIndexOf('.', idx - 1) : -1;
  }
  return -1;
}

/**
 * Extracts a readable excerpt around a keyword match: expands to sentence
 * boundaries (. or newline, decimal points excluded) with a hard cap so a
 * single run-on paragraph can't produce an unbounded "requirement text".
 */
export function extractExcerpt(text: string, matchIndex: number, matchLength: number, maxLen = 500): string {
  const searchStart = Math.max(0, matchIndex - 300);
  const before = findSentenceStartIndex(text, matchIndex, searchStart);
  const newlineBefore = text.lastIndexOf('\n', matchIndex);
  const start = Math.max(searchStart, before === -1 ? 0 : before + 1, newlineBefore === -1 ? 0 : newlineBefore + 1);

  const searchEnd = Math.min(text.length, matchIndex + matchLength + 400);
  const afterDot = findSentenceEndIndex(text, matchIndex + matchLength, searchEnd);
  const afterNewline = text.indexOf('\n', matchIndex + matchLength);
  let end = searchEnd;
  if (afterDot !== -1) end = Math.min(end, afterDot + 1);
  if (afterNewline !== -1 && afterNewline < searchEnd) end = Math.min(end, afterNewline + 1);
  if (end <= matchIndex) end = searchEnd;

  const excerpt = text.slice(start, end).trim();
  return excerpt.length > maxLen ? `${excerpt.slice(0, maxLen).trim()}…` : excerpt;
}

/**
 * Bounds a forward search window to the end of the current sentence (or
 * maxChars, whichever comes first) so a value regex applied after a label
 * match can't reach into an unrelated later sentence.
 */
export function boundToSentence(text: string, fromIndex: number, maxChars: number): string {
  const hardEnd = Math.min(text.length, fromIndex + maxChars);
  const sentenceEnd = findSentenceEndIndex(text, fromIndex, hardEnd);
  const end = sentenceEnd === -1 ? hardEnd : Math.min(hardEnd, sentenceEnd + 1);
  return text.slice(fromIndex, end);
}

export interface KeywordHit {
  keyword: string;
  index: number;
}

export function findKeywordHit(text: string, keywords: string[]): KeywordHit | null {
  const lower = text.toLowerCase();
  for (const keyword of keywords) {
    const idx = lower.indexOf(keyword.toLowerCase());
    if (idx !== -1) return { keyword, index: idx };
  }
  return null;
}

export function findAllKeywordHits(text: string, keywords: string[]): KeywordHit[] {
  const lower = text.toLowerCase();
  const hits: KeywordHit[] = [];
  for (const keyword of keywords) {
    let from = 0;
    const kw = keyword.toLowerCase();
    for (;;) {
      const idx = lower.indexOf(kw, from);
      if (idx === -1) break;
      hits.push({ keyword, index: idx });
      from = idx + kw.length;
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

const MANDATORY_SIGNALS = /\b(shall|must|mandatory|required to|is required|has to|compulsory)\b/i;
const DESIRABLE_SIGNALS = /\b(may|desirable|preferable|preferred|optional|added advantage|will be given weightage)\b/i;

/**
 * Defaults to mandatory when signal words are absent or ambiguous — for a
 * compliance checklist, under-flagging a real requirement is worse than
 * over-flagging a desirable one (the user can downgrade it after review).
 */
export function classifyMandatory(excerpt: string): boolean {
  const hasMandatory = MANDATORY_SIGNALS.test(excerpt);
  const hasDesirable = DESIRABLE_SIGNALS.test(excerpt);
  if (hasDesirable && !hasMandatory) return false;
  return true;
}
