import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { deleteObject } from '@/lib/storage/s3';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireRoleOrResponse('BID_MANAGER', 'Only a bid manager or admin can remove a company document.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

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

  await recordAudit(db, {
    userId: user.id,
    entityType: 'CompanyDocumentLibrary',
    entityId: doc.id,
    fieldName: 'delete',
    oldValue: doc.label
  });

  return NextResponse.json({ ok: true });
}
