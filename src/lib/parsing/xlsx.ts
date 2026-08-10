import ExcelJS from 'exceljs';
import type { ParsedFile, ParsedSection } from './types';

const MAX_ROWS_PER_SHEET = 2000;

export async function parseXlsx(buffer: Buffer): Promise<ParsedFile> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

  const sections: ParsedSection[] = [];
  const warnings: string[] = [];
  let sectionIndex = 0;

  workbook.eachSheet((sheet) => {
    const lines: string[] = [];
    const rowCount = Math.min(sheet.rowCount, MAX_ROWS_PER_SHEET);
    if (sheet.rowCount > MAX_ROWS_PER_SHEET) {
      warnings.push(`Sheet "${sheet.name}" has ${sheet.rowCount} rows — only the first ${MAX_ROWS_PER_SHEET} were scanned.`);
    }

    for (let r = 1; r <= rowCount; r++) {
      const row = sheet.getRow(r);
      const cells: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell) => {
        const value = cell.value;
        if (value === null || value === undefined) return;
        const text = typeof value === 'object' && value !== null && 'result' in value ? String((value as { result: unknown }).result) : String(value);
        if (text.trim()) cells.push(text.trim());
      });
      if (cells.length) lines.push(`Row ${r}: ${cells.join(' | ')}`);
    }

    const text = lines.join('\n').trim();
    if (text) {
      sections.push({ sectionIndex: sectionIndex++, heading: sheet.name, text });
    }
  });

  return { sections, warnings };
}
