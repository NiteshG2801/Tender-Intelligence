import ExcelJS from 'exceljs';
import type { ParsedFile, ParsedSection } from './types';

const MAX_ROWS_PER_SHEET = 2000;
const HEADER_SEARCH_ROWS = 10;

// A normal .xlsx/.xlsm is a ZIP archive (starts with "PK"). A password-
// encrypted OOXML workbook is instead wrapped in an OLE Compound File
// container (the same container format legacy .xls uses) -- ExcelJS can't
// open either, and throws an unhelpful generic error if we don't check
// first. Detecting this up front lets us report the real reason clearly
// instead of a cryptic parse failure, and we never attempt to bypass it.
const OLE_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

function isOleContainer(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(OLE_SIGNATURE);
}

const BOQ_HEADER_PATTERNS: { field: string; patterns: RegExp[] }[] = [
  { field: 'Item', patterns: [/^item\s*no\.?$/i, /^sl\.?\s*no\.?$/i, /^s\.?\s*no\.?$/i, /^item$/i] },
  { field: 'Description', patterns: [/description/i, /particulars/i, /item description/i] },
  { field: 'Unit', patterns: [/^unit$/i, /^uom$/i, /unit of measure/i] },
  { field: 'Quantity', patterns: [/^qty\.?$/i, /^quantity$/i] },
  { field: 'Rate', patterns: [/^rate$/i, /rate \(/i, /unit rate/i] },
  { field: 'Amount', patterns: [/^amount$/i, /^value$/i, /total amount/i, /total value/i] },
  { field: 'Schedule/Category', patterns: [/^schedule$/i, /^category$/i, /^section$/i, /^chapter$/i] }
];

function matchBoqHeader(cellText: string): string | null {
  for (const { field, patterns } of BOQ_HEADER_PATTERNS) {
    if (patterns.some((p) => p.test(cellText.trim()))) return field;
  }
  return null;
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && 'result' in value) return String((value as { result: unknown }).result ?? '');
  if (typeof value === 'object' && 'richText' in value) {
    return (value as { richText: { text: string }[] }).richText.map((t) => t.text).join('');
  }
  return String(value);
}

/**
 * Reads .xlsx/.xlsm workbooks -- including hidden sheets (flagged, not
 * skipped), merged cells (ExcelJS surfaces a merged range's value only on
 * its top-left cell; the empty-cell skip below already handles that
 * correctly), and formula cells (via `.result`). Never writes the workbook
 * back out, so the original file -- including any VBA project in an .xlsm --
 * is never touched; only the caller's separately-stored original upload is
 * ever served back for download.
 */
export async function parseXlsx(buffer: Buffer): Promise<ParsedFile> {
  if (isOleContainer(buffer)) {
    return {
      sections: [],
      warnings: [
        'This workbook appears to be password-protected/encrypted and cannot be opened without its password. Provide an unprotected copy, or share the password through a secure channel outside this system -- it will not be guessed or bypassed.'
      ]
    };
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch (err) {
    return {
      sections: [],
      warnings: [`Could not open this workbook: ${err instanceof Error ? err.message : String(err)}. It may be corrupted or in an unsupported format.`]
    };
  }

  const sections: ParsedSection[] = [];
  const warnings: string[] = [];
  let sectionIndex = 0;

  workbook.eachSheet((sheet) => {
    const isHidden = sheet.state === 'hidden' || sheet.state === 'veryHidden';
    const rowCount = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET);
    if (sheet.rowCount > MAX_ROWS_PER_SHEET) {
      warnings.push(`Sheet "${sheet.name}" has ${sheet.rowCount} rows — only the first ${MAX_ROWS_PER_SHEET} were scanned.`);
    }

    // Look for a BOQ-style header row (Item/Description/Unit/Qty/Rate/Amount)
    // in the first few rows so data rows can be labelled by column instead of
    // dumped as an unlabelled "Row N: v1 | v2 | v3" list.
    let headerMap: Map<number, string> | null = null;
    let headerRowIndex = -1;
    for (let r = 1; r <= Math.min(rowCount, HEADER_SEARCH_ROWS); r++) {
      const row = sheet.getRow(r);
      const candidate = new Map<number, string>();
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const field = matchBoqHeader(cellText(cell.value));
        if (field) candidate.set(colNumber, field);
      });
      // Require at least 3 recognized BOQ columns to treat this as a real header row.
      if (candidate.size >= 3) {
        headerMap = candidate;
        headerRowIndex = r;
        break;
      }
    }

    const lines: string[] = [];
    for (let r = 1; r <= rowCount; r++) {
      if (r === headerRowIndex) continue;
      const row = sheet.getRow(r);
      if (headerMap) {
        const parts: string[] = [];
        row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
          const text = cellText(cell.value).trim();
          if (!text) return;
          const label = headerMap!.get(colNumber);
          parts.push(label ? `${label}: ${text}` : text);
        });
        if (parts.length) lines.push(parts.join(' | '));
      } else {
        const cells: string[] = [];
        row.eachCell({ includeEmpty: false }, (cell) => {
          const text = cellText(cell.value).trim();
          if (text) cells.push(text);
        });
        if (cells.length) lines.push(`Row ${r}: ${cells.join(' | ')}`);
      }
    }

    const text = lines.join('\n').trim();
    if (text) {
      sections.push({
        sectionIndex: sectionIndex++,
        heading: isHidden ? `${sheet.name} (hidden sheet)` : sheet.name,
        text
      });
    } else if (isHidden) {
      warnings.push(`Sheet "${sheet.name}" is hidden and has no readable content.`);
    }
  });

  return { sections, warnings };
}
