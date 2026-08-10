import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { buildStorageKey, uploadObject } from '@/lib/storage/s3';
import { mimeFromFilename } from '@/lib/parsing/mime';
import { recordAudit } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  const documents = await db.companyDocumentLibrary.findMany({ orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ documents });
}

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot add company documents.' }, { status: 403 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Expected multipart/form-data.' }, { status: 400 });
  }

  const file = formData.get('file');
  const docType = String(formData.get('docType') ?? '').trim();
  const label = String(formData.get('label') ?? '').trim();
  const issueDate = formData.get('issueDate');
  const expiryDate = formData.get('expiryDate');

  if (!(file instanceof File) || !docType || !label) {
    return NextResponse.json({ error: 'file, docType and label are required.' }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storageKey = buildStorageKey('library', file.name);
  await uploadObject(storageKey, buffer, mimeFromFilename(file.name));

  const doc = await db.companyDocumentLibrary.create({
    data: {
      docType,
      label,
      storageKey,
      filename: file.name,
      issueDate: issueDate ? new Date(String(issueDate)) : null,
      expiryDate: expiryDate ? new Date(String(expiryDate)) : null
    }
  });

  await recordAudit(db, {
    userId: user.id,
    entityType: 'CompanyDocumentLibrary',
    entityId: doc.id,
    fieldName: 'create',
    newValue: doc.label
  });

  return NextResponse.json({ document: doc }, { status: 201 });
}
