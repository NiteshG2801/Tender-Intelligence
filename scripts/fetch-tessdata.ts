import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TESSDATA_URL = 'https://tessdata.projectnaptha.com/4.0.0/eng.traineddata';
const OUT_DIR = path.join(process.cwd(), 'tessdata');
const OUT_FILE = path.join(OUT_DIR, 'eng.traineddata');

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  // eslint-disable-next-line no-console
  console.log(`Downloading OCR language data from ${TESSDATA_URL} ...`);
  const res = await fetch(TESSDATA_URL);
  if (!res.ok) {
    throw new Error(`Failed to download tessdata: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(OUT_FILE, buf);
  // eslint-disable-next-line no-console
  console.log(`Saved ${OUT_FILE} (${buf.length} bytes). OCR fallback is now available offline at runtime.`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Could not fetch tessdata at build time — OCR fallback will be disabled at runtime.', err);
  // Non-fatal: the app checks for this file's presence and skips OCR gracefully if absent.
  process.exit(0);
});
