import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { deleteObject } from '@/lib/storage/s3';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'BID_MANAGER')) {
    return NextResponse.json({ error: 'Only a bid manager or admin can remove a company document.' }, { status: 403 });
  }

  const doc = await db.companyDocumentLibrary.findUnique({ where: { id: params.id } });
  if (!doc) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  const inUse = await db.eligibilityCriterion.count({ where: { evidenceFileId: doc.id } });
  const mapped = await db.submissionDocument.count({ where: { mappedCompanyFileId: doc.id } });
  if (inUse > 0 || mapped > 0) {
    return NextResponse.json(
      { error: `This document is referenced by ${inUse + mapped} tender item(s) and cannot be deleted. Unlink it first.` },
      { status: 409 }
    );
  }

  await db.companyDocumentLibrary.delete({ where: { id: doc.id } });
  await deleteObject(doc.storageKey).catch(() => undefined);

  return NextResponse.json({ ok: true });
}
