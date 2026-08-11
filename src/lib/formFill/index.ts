import { detectDocxBlanks, fillDocxBlanks } from './docxFill';
import { detectPdfBlanks, fillPdfBlanks } from './pdfFill';
export type { DetectedBlank } from './shared';
import type { DetectedBlank } from './shared';

export type FormFillKind = 'docx' | 'pdf' | 'unsupported';

export function formFillKindForMime(mimeType: string): FormFillKind {
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (mimeType === 'application/pdf') return 'pdf';
  return 'unsupported';
}

export async function detectBlanks(mimeType: string, buffer: Buffer): Promise<DetectedBlank[]> {
  const kind = formFillKindForMime(mimeType);
  if (kind === 'docx') return detectDocxBlanks(buffer);
  if (kind === 'pdf') return detectPdfBlanks(buffer);
  return [];
}

export async function fillBlanks(mimeType: string, buffer: Buffer, values: (string | undefined)[]): Promise<Buffer> {
  const kind = formFillKindForMime(mimeType);
  if (kind === 'docx') return fillDocxBlanks(buffer, values);
  if (kind === 'pdf') return fillPdfBlanks(buffer, values);
  throw new Error('This file format is not supported for form filling (only .docx and .pdf are).');
}
