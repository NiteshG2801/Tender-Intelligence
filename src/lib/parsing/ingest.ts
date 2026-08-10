import { parseDocx } from './docx';
import { parsePdf } from './pdf';
import { parseXlsx } from './xlsx';
import { ocrPageText } from './ocr';
import { detectKind, type ParsedFile } from './types';

const MAX_OCR_PAGES_PER_FILE = 25;
const MIN_CHARS_PER_PAGE = 40;

export async function parseSingleFile(filename: string, mimeType: string, buffer: Buffer): Promise<ParsedFile> {
  const kind = detectKind(filename, mimeType);

  switch (kind) {
    case 'pdf': {
      const parsed = await parsePdf(buffer);
      return runOcrPass(buffer, parsed);
    }
    case 'docx':
      return parseDocx(buffer);
    case 'xlsx':
      return parseXlsx(buffer);
    default:
      return {
        sections: [],
        warnings: [`Unsupported file type for "${filename}" — no automatic extraction was attempted. Review manually.`]
      };
  }
}

async function runOcrPass(buffer: Buffer, parsed: ParsedFile): Promise<ParsedFile> {
  const flaggedPages = parsed.sections.filter((s) => s.needsOcrReview && s.pageNumber);
  if (flaggedPages.length === 0) return parsed;

  const toProcess = flaggedPages.slice(0, MAX_OCR_PAGES_PER_FILE);
  if (flaggedPages.length > MAX_OCR_PAGES_PER_FILE) {
    parsed.warnings.push(
      `${flaggedPages.length} pages were flagged for OCR review; only the first ${MAX_OCR_PAGES_PER_FILE} were attempted automatically. The remainder stay flagged MANUAL/OCR REVIEW REQUIRED.`
    );
  }

  for (const section of toProcess) {
    const ocrText = await ocrPageText(buffer, section.pageNumber as number);
    if (ocrText && ocrText.length >= MIN_CHARS_PER_PAGE) {
      section.text = ocrText;
      section.needsOcrReview = false;
      section.ocrApplied = true;
    }
    // If OCR was unavailable, failed, or still yielded too little text, the
    // section is left exactly as-is: needsOcrReview stays true so the page
    // remains visibly flagged MANUAL/OCR REVIEW REQUIRED rather than being
    // silently accepted.
  }

  return parsed;
}
