import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ParsedFile, ParsedSection } from './types';

// A real content page in a tender document typically yields hundreds of
// characters of text. A page falling well below this is very likely a scanned
// image with no text layer, so it's flagged for OCR review rather than
// silently treated as an empty section (Mandatory Analysis Rule 5).
const MIN_CHARS_PER_PAGE = 40;

export async function parsePdf(buffer: Buffer): Promise<ParsedFile> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true
  });

  const pdf = await loadingTask.promise;
  const sections: ParsedSection[] = [];
  const warnings: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const needsOcrReview = text.length < MIN_CHARS_PER_PAGE;
      if (needsOcrReview) {
        warnings.push(
          `Page ${pageNum} has very little extractable text (${text.length} chars) — likely a scanned image; flagged for OCR review.`
        );
      }

      sections.push({
        sectionIndex: pageNum - 1,
        pageNumber: pageNum,
        text,
        needsOcrReview
      });

      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }

  return { sections, warnings };
}

export async function renderPageToPng(buffer: Buffer, pageNumber: number, scale = 2): Promise<Buffer> {
  // Lazy import: `canvas` is an optional native dependency (see package.json).
  // webpackIgnore keeps this a true runtime-only resolution — without it,
  // webpack tries to statically resolve 'canvas' at build time and the build
  // fails outright on any host where the optional dependency isn't installed.
  // If it isn't installed/buildable on this host, OCR rendering is unavailable
  // and the caller should keep the page flagged for manual review instead of
  // silently pretending OCR ran.
  const { createCanvas } = await import(/* webpackIgnore: true */ 'canvas');

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, isEvalSupported: false });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(viewport.width, viewport.height);
    const context = canvas.getContext('2d');
    await page.render({
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport
    }).promise;
    return canvas.toBuffer('image/png');
  } finally {
    await pdf.destroy();
  }
}
