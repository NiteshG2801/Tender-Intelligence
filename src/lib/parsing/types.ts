export interface ParsedSection {
  sectionIndex: number;
  pageNumber?: number;
  heading?: string;
  text: string;
  needsOcrReview?: boolean;
  ocrApplied?: boolean;
}

export interface ParsedFile {
  sections: ParsedSection[];
  warnings: string[];
}

export interface ExtractedZipEntry {
  filename: string;
  buffer: Buffer;
}

export type SupportedKind = 'pdf' | 'docx' | 'xlsx' | 'zip' | 'unsupported';

export function detectKind(filename: string, mimeType?: string): SupportedKind {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'pdf';
  if (ext === 'docx' || ext === 'doc') return 'docx';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext === 'zip') return 'zip';
  return 'unsupported';
}
