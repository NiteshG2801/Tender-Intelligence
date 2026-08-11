export function normalizeValue(v: string): string {
  return v
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/, '')
    .trim();
}

// Common abbreviations whose period doesn't end a sentence even though it's
// followed by a space -- most importantly "Rs." (a very common Indian
// currency prefix, e.g. "Rs. 5,00,000"), where treating it as a sentence end
// truncated the search window right before the amount it was introducing.
const ABBREVIATIONS = new Set(['rs', 'no', 'nos', 'mr', 'mrs', 'ms', 'dr', 'vs', 'st', 'fig', 'pg', 'pp', 'vol', 'para', 'sec', 'cl', 'sr', 'jr']);

function isRealSentenceBoundary(text: string, periodIndex: number): boolean {
  // A '.' immediately followed by a digit is almost always a decimal point
  // (e.g. "0.5%", "Rs.100") rather than a sentence end.
  const next = text[periodIndex + 1];
  if (next && /\d/.test(next)) return false;

  const wordBefore = text.slice(Math.max(0, periodIndex - 6), periodIndex).match(/([a-zA-Z]+)$/);
  if (wordBefore && ABBREVIATIONS.has(wordBefore[1].toLowerCase())) return false;

  return true;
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
 * boundaries (. or newline, decimal points excluded).
 *
 * The backward search is NOT capped to a fixed lookback window — an earlier
 * version stopped hunting for a sentence start 300 chars before the match,
 * so a requirement with no period in that stretch (e.g. a clause with
 * sub-bullets, or one that opens the page) had its opening words silently
 * cut off. Each chunk is already bounded to one page/section (see
 * buildCorpus), so searching all the way back to the start of the chunk is
 * safe and never actually unbounded. If no sentence boundary exists at all,
 * the excerpt falls back to the start of the chunk rather than an arbitrary
 * cutoff -- the beginning of the requirement is never trimmed away.
 *
 * maxLen only trims the END of a very long excerpt (with an ellipsis), never
 * the start, so a requirement's opening text always survives intact.
 */
export function extractExcerpt(text: string, matchIndex: number, matchLength: number, maxLen = 800): string {
  const before = findSentenceStartIndex(text, matchIndex, 0);
  const newlineBefore = text.lastIndexOf('\n', matchIndex);
  const start = Math.max(before === -1 ? 0 : before + 1, newlineBefore === -1 ? 0 : newlineBefore + 1);

  const afterDot = findSentenceEndIndex(text, matchIndex + matchLength, text.length);
  const afterNewline = text.indexOf('\n', matchIndex + matchLength);
  let end = text.length;
  if (afterDot !== -1) end = Math.min(end, afterDot + 1);
  if (afterNewline !== -1) end = Math.min(end, afterNewline + 1);
  if (end <= matchIndex) end = text.length;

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

/**
 * 1-based line number of a character offset within a chunk's text. This is
 * relative to the extracted section/page text stored in FileSection, not the
 * original document's typeset line numbering (which isn't recoverable from
 * parsed text) -- an honest approximation, shown as "Line N" of the cited
 * page/section rather than claimed as the document's own line numbers.
 */
export function getLineNumber(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') line++;
  }
  return line;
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
