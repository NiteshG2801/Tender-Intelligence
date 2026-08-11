import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { deleteObject } from '@/lib/storage/s3';

export const runtime = 'nodejs';

export async function DELETE(_req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  const auth = await requireRoleOrResponse('REVIEWER', 'Viewers cannot remove tender files.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const file = await db.tenderFile.findUnique({ where: { id: params.fileId } });
  if (!file || file.tenderId !== params.id) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 });
  }

  // Deletes the DB row first (sections cascade, and any extracted
  // fields/criteria/documents/risks that cited this file have their
  // sourceFileId set to null via the schema's onDelete: SetNull -- their
  // extracted data is kept, just without a source citation) so the app's
  // visible state stays consistent even if the storage delete below fails.
  await db.tenderFile.delete({ where: { id: file.id } });

  try {
    await deleteObject(file.storageKey);
  } catch (err) {
    // Non-fatal: the DB record is already gone, so at worst this leaves an
    // orphaned object in storage rather than a broken reference in the app.
    // eslint-disable-next-line no-console
    console.error(`Failed to delete storage object ${file.storageKey}:`, err);
  }

  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'TenderFile',
    entityId: file.id,
    fieldName: 'delete',
    oldValue: file.filename
  });

  return NextResponse.json({ success: true });
}
