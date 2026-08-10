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
  // .docx/.xlsx only: mammoth and ExcelJS read the modern zip-based OOXML
  // format, not the legacy binary OLE Compound File format real pre-2007
  // .doc/.xls files use -- routing those here would fail to parse anyway,
  // so they're reported as unsupported rather than silently mis-typed.
  if (ext === 'docx') return 'docx';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'zip') return 'zip';
  return 'unsupported';
}
