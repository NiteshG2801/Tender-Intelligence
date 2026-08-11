import AdmZip from 'adm-zip';
import { BLANK_RUN_RE, labelFromPrecedingText, xmlDecode, xmlEscape, type DetectedBlank } from './shared';

interface RawRun {
  raw: string;
  start: number;
  end: number;
}

type Token = { kind: 'paragraphBreak' } | ({ kind: 'run' } & RawRun);

interface Span {
  start: number;
  end: number;
}

interface LogicalBlank {
  spans: Span[];
  label: string;
}

// Matches either a paragraph start (so label text never bleeds across a
// paragraph break) or a run's text node -- <w:t> never contains nested
// elements, only escaped text, so a non-greedy "no '<' inside" capture is
// safe here.
const TOKEN_RE = /<w:p(?:\s[^>]*)?>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g;

function extractTokens(xml: string): Token[] {
  const tokens: Token[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(xml))) {
    if (m[1] === undefined) {
      tokens.push({ kind: 'paragraphBreak' });
    } else {
      const contentStart = m.index + m[0].indexOf('>') + 1;
      tokens.push({ kind: 'run', raw: m[1], start: contentStart, end: contentStart + m[1].length });
    }
  }
  return tokens;
}

function isBlankRun(run: RawRun): boolean {
  const trimmed = xmlDecode(run.raw).trim();
  return trimmed.length > 0 && /^_{4,}$/.test(trimmed);
}

/**
 * Finds fillable blanks in a DOCX's document.xml: a run whose entire text is
 * underscores (a dedicated "blank line", merging consecutive such runs into
 * one logical field), or a run of 4+ underscores inline within a run that
 * also carries a label (e.g. "Name of Bidder: __________" in one run). Every
 * detected span records its exact byte offset in the raw XML so filling is a
 * surgical substring replacement -- nothing else in the document is touched.
 */
function detectBlanksInXml(xml: string): LogicalBlank[] {
  const tokens = extractTokens(xml);
  const blanks: LogicalBlank[] = [];
  let precedingText = '';
  let prevRun: RawRun | null = null;

  for (const token of tokens) {
    if (token.kind === 'paragraphBreak') {
      precedingText = '';
      prevRun = null;
      continue;
    }

    const run = token;

    if (isBlankRun(run)) {
      const last = blanks[blanks.length - 1];
      if (last && prevRun && isBlankRun(prevRun)) {
        last.spans.push({ start: run.start, end: run.end });
      } else {
        blanks.push({ spans: [{ start: run.start, end: run.end }], label: labelFromPrecedingText(precedingText, blanks.length) });
      }
      precedingText = '';
      prevRun = run;
      continue;
    }

    BLANK_RUN_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    let lastConsumed = 0;
    while ((match = BLANK_RUN_RE.exec(run.raw))) {
      const before = run.raw.slice(lastConsumed, match.index);
      const spanStart = run.start + match.index;
      const spanEnd = spanStart + match[0].length;
      blanks.push({
        spans: [{ start: spanStart, end: spanEnd }],
        label: labelFromPrecedingText(precedingText + xmlDecode(before), blanks.length)
      });
      lastConsumed = match.index + match[0].length;
      precedingText = '';
    }

    if (lastConsumed < run.raw.length) {
      precedingText += xmlDecode(run.raw.slice(lastConsumed));
      if (precedingText.length > 300) precedingText = precedingText.slice(-300);
    }
    prevRun = run;
  }

  return blanks;
}

function getDocumentXml(zip: AdmZip): string {
  const entry = zip.getEntry('word/document.xml');
  if (!entry) throw new Error('Not a valid .docx file (missing word/document.xml).');
  return entry.getData().toString('utf-8');
}

export function detectDocxBlanks(buffer: Buffer): DetectedBlank[] {
  const zip = new AdmZip(buffer);
  const xml = getDocumentXml(zip);
  return detectBlanksInXml(xml).map((b, index) => ({ index, label: b.label }));
}

/**
 * Regenerates the DOCX with only the detected blanks' text replaced --
 * every other byte of every other part of the zip (styles, media, fonts,
 * headers/footers, any VBA project) is copied through untouched, and
 * document.xml itself is only edited at the exact recorded blank offsets.
 */
export function fillDocxBlanks(buffer: Buffer, values: (string | undefined)[]): Buffer {
  const zip = new AdmZip(buffer);
  const xml = getDocumentXml(zip);
  const blanks = detectBlanksInXml(xml);

  const replacements: { start: number; end: number; text: string }[] = [];
  blanks.forEach((blank, i) => {
    const value = values[i];
    if (value === undefined || value.trim() === '') return;
    blank.spans.forEach((span, spanIndex) => {
      replacements.push({ start: span.start, end: span.end, text: spanIndex === 0 ? xmlEscape(value) : '' });
    });
  });

  replacements.sort((a, b) => b.start - a.start);
  let newXml = xml;
  for (const r of replacements) {
    newXml = newXml.slice(0, r.start) + r.text + newXml.slice(r.end);
  }

  zip.updateFile('word/document.xml', Buffer.from(newXml, 'utf-8'));
  return zip.toBuffer();
}
