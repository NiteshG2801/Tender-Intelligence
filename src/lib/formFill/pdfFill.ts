import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, PDFTextField, StandardFonts, rgb } from 'pdf-lib';
import { BLANK_RUN_RE, labelFromPrecedingText, type DetectedBlank } from './shared';

interface PositionedBlank {
  page: number; // 0-based
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

/**
 * Two independent fill strategies, tried in order:
 *
 * 1. Real AcroForm text fields, if the PDF has any -- the safe, standard case;
 *    filling these is exactly what they're designed for and never touches
 *    anything else on the page.
 * 2. Otherwise, a flat PDF with visual underscore blanks: pdfjs-dist's
 *    positioned text extraction locates each blank's exact (page, x, y), and
 *    filling draws new text at that same position via pdf-lib -- a strictly
 *    additive overlay. The original content stream is never edited, so nothing
 *    that was already on the page can be altered, only added to.
 */

async function detectAcroFormBlanks(buffer: Buffer): Promise<DetectedBlank[] | null> {
  const pdfDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const fields = pdfDoc.getForm().getFields();
  const textFields = fields.filter((f): f is PDFTextField => f instanceof PDFTextField);
  if (textFields.length === 0) return null;
  return textFields.map((f, index) => ({ index, label: f.getName() }));
}

async function detectPositionedBlanks(buffer: Buffer): Promise<{ blanks: DetectedBlank[]; positions: PositionedBlank[] }> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, isEvalSupported: false, disableFontFace: true });
  const pdf = await loadingTask.promise;
  const positions: PositionedBlank[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      let precedingText = '';

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const str = item.str;
        const trimmed = str.trim();

        if (trimmed.length > 0 && /^_{4,}$/.test(trimmed)) {
          positions.push({
            page: pageNum - 1,
            x: item.transform[4],
            y: item.transform[5],
            width: item.width,
            height: item.height || 10,
            label: labelFromPrecedingText(precedingText, positions.length)
          });
          precedingText = '';
          continue;
        }

        BLANK_RUN_RE.lastIndex = 0;
        const match = BLANK_RUN_RE.exec(str);
        if (match) {
          const before = str.slice(0, match.index);
          // Approximates the label portion's width by its share of the whole
          // run's reported width (proportional to character count) since
          // pdfjs only gives one width for the whole text item, not per-char.
          const charWidth = str.length > 0 ? item.width / str.length : 0;
          positions.push({
            page: pageNum - 1,
            x: item.transform[4] + before.length * charWidth,
            y: item.transform[5],
            width: match[0].length * charWidth,
            height: item.height || 10,
            label: labelFromPrecedingText(precedingText + before, positions.length)
          });
          precedingText = '';
          continue;
        }

        precedingText += `${str} `;
        if (precedingText.length > 300) precedingText = precedingText.slice(-300);
      }

      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }

  return { blanks: positions.map((p, index) => ({ index, label: p.label })), positions };
}

export async function detectPdfBlanks(buffer: Buffer): Promise<DetectedBlank[]> {
  const acroFormBlanks = await detectAcroFormBlanks(buffer);
  if (acroFormBlanks) return acroFormBlanks;
  const { blanks } = await detectPositionedBlanks(buffer);
  return blanks;
}

export async function fillPdfBlanks(buffer: Buffer, values: (string | undefined)[]): Promise<Buffer> {
  const acroFormBlanks = await detectAcroFormBlanks(buffer);

  if (acroFormBlanks) {
    const pdfDoc = await PDFDocument.load(buffer, { updateMetadata: false });
    const form = pdfDoc.getForm();
    const fields = form.getFields().filter((f): f is PDFTextField => f instanceof PDFTextField);
    fields.forEach((field, i) => {
      const value = values[i];
      if (value !== undefined && value.trim() !== '') {
        field.setText(value);
      }
    });
    const bytes = await pdfDoc.save();
    return Buffer.from(bytes);
  }

  const { positions } = await detectPositionedBlanks(buffer);
  const pdfDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  positions.forEach((pos, i) => {
    const value = values[i];
    if (value === undefined || value.trim() === '') return;
    const page = pages[pos.page];
    if (!page) return;
    // Masks the original underscores with a white rectangle first so the
    // filled value reads cleanly instead of overlapping them -- still a
    // purely additive edit (drawn on top), the original content stream
    // underneath is never touched or removed.
    page.drawRectangle({
      x: pos.x - 1,
      y: pos.y - 2,
      width: pos.width + 2,
      height: pos.height + 4,
      color: rgb(1, 1, 1)
    });
    page.drawText(value, {
      x: pos.x,
      y: pos.y,
      size: 10,
      font,
      color: rgb(0, 0, 0.6)
    });
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
