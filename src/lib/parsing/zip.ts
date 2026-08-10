import AdmZip from 'adm-zip';
import type { ExtractedZipEntry } from './types';

const IGNORED_PATTERNS = [/^__MACOSX\//, /\/\.DS_Store$/, /(^|\/)Thumbs\.db$/i];

// Defensive ceilings against a decompression bomb or a many-thousand-entry
// archive -- every later parsing stage has its own bound (MAX_ROWS_PER_SHEET,
// MAX_OCR_PAGES_PER_FILE); this is the equivalent for the first stage, which
// controls how many files even reach those. Generous relative to any
// legitimate multi-volume tender bundle.
const MAX_ZIP_ENTRIES = 2000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

export function extractZip(buffer: Buffer): ExtractedZipEntry[] {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries().filter((entry) => !entry.isDirectory && !IGNORED_PATTERNS.some((re) => re.test(entry.entryName)));

  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`This ZIP contains ${entries.length} files, which is over the ${MAX_ZIP_ENTRIES}-file limit per upload.`);
  }

  const totalUncompressedBytes = entries.reduce((sum, entry) => sum + entry.header.size, 0);
  if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
    throw new Error(
      `This ZIP would decompress to over ${Math.round(MAX_TOTAL_UNCOMPRESSED_BYTES / (1024 * 1024 * 1024))} GB, which is over the per-upload limit.`
    );
  }

  return entries.map((entry) => ({ filename: entry.entryName, buffer: entry.getData() }));
}
