import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser, requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { extractZip } from '@/lib/parsing/zip';
import { parseSingleFile } from '@/lib/parsing/ingest';
import { detectAddendum } from '@/lib/parsing/volumeCheck';
import { detectKind } from '@/lib/parsing/types';
import { mimeFromFilename } from '@/lib/parsing/mime';
import { buildStorageKey, uploadObject } from '@/lib/storage/s3';

export const runtime = 'nodejs';

interface PendingFile {
  filename: string;
  buffer: Buffer;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const files = await db.tenderFile.findMany({
    where: { tenderId: params.id },
    include: { sections: { orderBy: { sectionIndex: 'asc' } } },
    orderBy: { uploadedAt: 'asc' }
  });

  return NextResponse.json({ files });
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireRoleOrResponse('REVIEWER', 'Viewers cannot upload tender files.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const tender = await db.tender.findUnique({ where: { id: params.id } });
  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Expected multipart/form-data with one or more "files" entries.' }, { status: 400 });
  }

  const uploaded = formData.getAll('files').filter((f): f is File => f instanceof File);
  if (uploaded.length === 0) {
    return NextResponse.json({ error: 'No files were provided.' }, { status: 400 });
  }

  const pending: PendingFile[] = [];
  for (const file of uploaded) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const kind = detectKind(file.name);
    if (kind === 'zip') {
      try {
        const entries = extractZip(buffer);
        for (const entry of entries) {
          pending.push({ filename: entry.filename, buffer: entry.buffer });
        }
      } catch (err) {
        return NextResponse.json({ error: `${file.name}: ${err instanceof Error ? err.message : String(err)}` }, { status: 400 });
      }
    } else {
      pending.push({ filename: file.name, buffer });
    }
  }

  const results: { filename: string; status: string; warnings: string[] }[] = [];

  for (const item of pending) {
    const mimeType = mimeFromFilename(item.filename);
    const { isAddendum, seq } = detectAddendum(item.filename);
    const storageKey = buildStorageKey(`tenders/${tender.id}`, item.filename);

    try {
      await uploadObject(storageKey, item.buffer, mimeType);
    } catch (err) {
      results.push({ filename: item.filename, status: 'STORAGE_FAILED', warnings: [String(err)] });
      continue;
    }

    const tenderFile = await db.tenderFile.create({
      data: {
        tenderId: tender.id,
        filename: item.filename,
        storageKey,
        mimeType,
        isAddendum,
        addendumSeq: seq,
        parseStatus: 'PARSING'
      }
    });

    try {
      const parsed = await parseSingleFile(item.filename, mimeType, item.buffer);

      if (parsed.sections.length > 0) {
        await db.fileSection.createMany({
          data: parsed.sections.map((s) => ({
            fileId: tenderFile.id,
            sectionIndex: s.sectionIndex,
            pageNumber: s.pageNumber ?? null,
            heading: s.heading ?? null,
            text: s.text,
            charCount: s.text.length,
            needsOcrReview: s.needsOcrReview ?? false,
            ocrApplied: s.ocrApplied ?? false
          }))
        });
      }

      await db.tenderFile.update({
        where: { id: tenderFile.id },
        data: { parseStatus: 'PARSED' }
      });

      await recordAudit(db, {
        userId: user.id,
        tenderId: tender.id,
        entityType: 'TenderFile',
        entityId: tenderFile.id,
        fieldName: 'upload',
        newValue: item.filename
      });

      results.push({ filename: item.filename, status: 'PARSED', warnings: parsed.warnings });
    } catch (err) {
      await db.tenderFile.update({
        where: { id: tenderFile.id },
        data: { parseStatus: 'FAILED', parseError: String(err) }
      });
      results.push({ filename: item.filename, status: 'FAILED', warnings: [String(err)] });
    }
  }

  await db.tender.update({ where: { id: tender.id }, data: { updatedAt: new Date() } });

  return NextResponse.json({ results });
}
