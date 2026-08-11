import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { getObjectBuffer, uploadObject, buildStorageKey } from '@/lib/storage/s3';
import { detectBlanks, fillBlanks, formFillKindForMime } from '@/lib/formFill';

export const runtime = 'nodejs';

async function loadFile(tenderId: string, fileId: string) {
  const file = await db.tenderFile.findUnique({ where: { id: fileId } });
  if (!file || file.tenderId !== tenderId) return null;
  return file;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const file = await loadFile(params.id, params.fileId);
  if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 });

  const kind = formFillKindForMime(file.mimeType);
  if (kind === 'unsupported') {
    return NextResponse.json({ kind, blanks: [], filledForms: [] });
  }

  const buffer = await getObjectBuffer(file.storageKey);
  const blanks = await detectBlanks(file.mimeType, buffer);

  const filledForms = await db.filledFormOutput.findMany({
    where: { sourceFileId: file.id },
    orderBy: { createdAt: 'desc' },
    include: { createdBy: true }
  });

  return NextResponse.json({
    kind,
    blanks,
    filledForms: filledForms.map((f) => ({
      id: f.id,
      filename: f.filename,
      createdAt: f.createdAt,
      createdByName: f.createdBy?.name ?? null
    }))
  });
}

const FillSchema = z.object({
  values: z.array(z.string().nullable())
});

export async function POST(req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  const auth = await requireRoleOrResponse('REVIEWER', 'Viewers cannot fill in forms.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const file = await loadFile(params.id, params.fileId);
  if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 });

  const kind = formFillKindForMime(file.mimeType);
  if (kind === 'unsupported') {
    return NextResponse.json({ error: 'This file format is not supported for form filling (only .docx and .pdf are).' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = FillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid fill request.' }, { status: 400 });
  }

  const originalBuffer = await getObjectBuffer(file.storageKey);
  const values = parsed.data.values.map((v) => v ?? undefined);

  let filledBuffer: Buffer;
  try {
    filledBuffer = await fillBlanks(file.mimeType, originalBuffer, values);
  } catch (err) {
    return NextResponse.json({ error: `Could not fill this form: ${err instanceof Error ? err.message : String(err)}` }, { status: 500 });
  }

  const filledFilename = file.filename.replace(/(\.[^.]+)$/, '-filled$1');
  const storageKey = buildStorageKey(`tenders/${params.id}/filled-forms`, filledFilename);
  await uploadObject(storageKey, filledBuffer, file.mimeType);

  const record = await db.filledFormOutput.create({
    data: {
      tenderId: params.id,
      sourceFileId: file.id,
      storageKey,
      filename: filledFilename,
      mimeType: file.mimeType,
      values: parsed.data.values,
      createdById: user.id
    }
  });

  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'FilledFormOutput',
    entityId: record.id,
    fieldName: 'create',
    newValue: filledFilename
  });

  return NextResponse.json({ filledForm: { id: record.id, filename: record.filename, createdAt: record.createdAt } }, { status: 201 });
}
