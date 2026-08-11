import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser, requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { deleteObject } from '@/lib/storage/s3';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      files: { orderBy: { uploadedAt: 'asc' } },
      extractedFields: { include: { sourceFile: true, supersededBy: true }, orderBy: { fieldKey: 'asc' } },
      eligibilityCriteria: { include: { sourceFile: true, evidenceFile: true }, orderBy: [{ mandatory: 'desc' }, { category: 'asc' }] },
      submissionDocuments: { include: { sourceFile: true, mappedCompanyFile: true }, orderBy: [{ mandatory: 'desc' }, { name: 'asc' }] }
    }
  });

  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  return NextResponse.json({ tender });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireRoleOrResponse('BID_MANAGER', 'Only a bid manager or admin can delete a tender.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const tender = await db.tender.findUnique({ where: { id: params.id }, include: { files: true } });
  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  // Recorded with tenderId: null (rather than the tender being deleted)
  // because AuditLog.tenderId cascades on Tender delete -- a normal audit
  // row referencing this tender would be destroyed by that same cascade a
  // moment later, erasing the only record that the deletion happened.
  await recordAudit(db, {
    userId: user.id,
    tenderId: null,
    entityType: 'Tender',
    entityId: tender.id,
    fieldName: 'delete',
    oldValue: tender.title
  });

  // All child rows (files/sections, extracted fields, criteria, documents,
  // audit logs referencing this tenderId) cascade via the schema's
  // onDelete: Cascade -- only the MinIO objects need explicit cleanup below,
  // since object storage isn't part of the DB transaction.
  await db.tender.delete({ where: { id: tender.id } });

  for (const file of tender.files) {
    try {
      await deleteObject(file.storageKey);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Failed to delete storage object ${file.storageKey}:`, err);
    }
  }

  return NextResponse.json({ success: true });
}
