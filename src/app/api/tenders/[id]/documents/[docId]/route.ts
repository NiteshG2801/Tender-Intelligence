import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { syncTenderStatusFromVerdict } from '@/lib/tenderStatus';

const UpdateSchema = z.object({
  status: z.enum(['COMPANY_INPUT_REQUIRED', 'IN_PROGRESS', 'READY', 'SUBMITTED']).optional(),
  owner: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  mandatory: z.boolean().optional(),
  mappedCompanyFileId: z.string().nullable().optional(),
  mappingConfirmed: z.boolean().optional()
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string; docId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot edit the document tracker.' }, { status: 403 });
  }

  const existing = await db.submissionDocument.findUnique({ where: { id: params.docId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update.', details: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  if (data.mappedCompanyFileId) {
    const doc = await db.companyDocumentLibrary.findUnique({ where: { id: data.mappedCompanyFileId } });
    if (!doc) {
      return NextResponse.json({ error: 'Company document not found in the library.' }, { status: 400 });
    }
  }

  // Changing which company file is mapped always resets confirmation — a
  // previously-confirmed match doesn't carry over to a different document,
  // and the system never assumes a stored document still satisfies a new
  // tender's specific validity/format requirement on its own (Phase 5 rule).
  const mappingChanged = data.mappedCompanyFileId !== undefined && data.mappedCompanyFileId !== existing.mappedCompanyFileId;
  const mappingConfirmed = mappingChanged ? false : data.mappingConfirmed ?? existing.mappingConfirmed;

  const updated = await db.submissionDocument.update({
    where: { id: existing.id },
    data: {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.owner !== undefined ? { owner: data.owner } : {}),
      ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
      ...(data.mandatory !== undefined ? { mandatory: data.mandatory } : {}),
      ...(data.mappedCompanyFileId !== undefined ? { mappedCompanyFileId: data.mappedCompanyFileId } : {}),
      mappingConfirmed
    }
  });

  const auditFields: [string, unknown, unknown][] = [
    ['status', existing.status, updated.status],
    ['owner', existing.owner, updated.owner],
    ['dueDate', existing.dueDate?.toISOString() ?? null, updated.dueDate?.toISOString() ?? null],
    ['mandatory', existing.mandatory, updated.mandatory],
    ['mappedCompanyFileId', existing.mappedCompanyFileId, updated.mappedCompanyFileId],
    ['mappingConfirmed', existing.mappingConfirmed, updated.mappingConfirmed]
  ];
  for (const [fieldName, oldValue, newValue] of auditFields) {
    if (oldValue === newValue) continue;
    await recordAudit(db, {
      userId: user.id,
      tenderId: params.id,
      entityType: 'SubmissionDocument',
      entityId: existing.id,
      fieldName,
      oldValue: oldValue == null ? null : String(oldValue),
      newValue: newValue == null ? null : String(newValue)
    });
  }

  const verdict = await syncTenderStatusFromVerdict(params.id);

  return NextResponse.json({ document: updated, verdict });
}
