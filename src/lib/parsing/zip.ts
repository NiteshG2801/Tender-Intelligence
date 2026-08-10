import AdmZip from 'adm-zip';
import type { ExtractedZipEntry } from './types';

const IGNORED_PATTERNS = [/^__MACOSX\//, /\/\.DS_Store$/, /(^|\/)Thumbs\.db$/i];

export function extractZip(buffer: Buffer): ExtractedZipEntry[] {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries();
  const files: ExtractedZipEntry[] = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    if (IGNORED_PATTERNS.some((re) => re.test(entry.entryName))) continue;
    files.push({ filename: entry.entryName, buffer: entry.getData() });
  }

  return files;
}
