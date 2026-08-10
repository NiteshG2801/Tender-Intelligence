import path from 'node:path';
import { existsSync } from 'node:fs';

let cachedAvailability: boolean | null = null;

/**
 * OCR depends on two things that may not be present on every host:
 * the `canvas` native module (optional dependency, see package.json) and the
 * bundled Tesseract language data (downloaded at Docker build time by
 * scripts/fetch-tessdata.ts). If either is missing, OCR is skipped rather
 * than faked — pages stay flagged MANUAL/OCR REVIEW REQUIRED.
 */
export async function isOcrAvailable(): Promise<boolean> {
  if (cachedAvailability !== null) return cachedAvailability;

  const tessdataPath = process.env.TESSDATA_PATH;
  const hasTessdata = !!tessdataPath && existsSync(path.join(tessdataPath, 'eng.traineddata'));

  let hasCanvas = true;
  try {
    // webpackIgnore: see the matching import in pdf.ts for why this must stay
    // a true runtime-only resolution rather than something webpack resolves
    // at build time.
    await import(/* webpackIgnore: true */ 'canvas');
  } catch {
    hasCanvas = false;
  }

  cachedAvailability = hasTessdata && hasCanvas;
  return cachedAvailability;
}

export async function ocrPageText(fileBuffer: Buffer, pageNumber: number): Promise<string | null> {
  if (!(await isOcrAvailable())) return null;

  try {
    const { renderPageToPng } = await import('./pdf');
    const { createWorker } = await import('tesseract.js');

    const png = await renderPageToPng(fileBuffer, pageNumber);
    const worker = await createWorker('eng', 1, {
      langPath: process.env.TESSDATA_PATH,
      gzip: false,
      cachePath: process.env.TESSDATA_PATH
    });

    try {
      const { data } = await worker.recognize(png);
      return data.text.trim();
    } finally {
      await worker.terminate();
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`OCR failed for page ${pageNumber}:`, err);
    return null;
  }
}
