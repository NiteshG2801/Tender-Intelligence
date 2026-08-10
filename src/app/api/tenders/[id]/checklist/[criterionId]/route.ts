import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { syncTenderStatusFromVerdict } from '@/lib/tenderStatus';

const UpdateSchema = z.object({
  status: z.enum(['PASS', 'CONDITIONAL_PASS', 'FAIL', 'UNKNOWN', 'CLARIFICATION_REQUIRED']).optional(),
  evidenceFileId: z.string().nullable().optional(),
  evidenceNote: z.string().nullable().optional(),
  owner: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  mandatory: z.boolean().optional()
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string; criterionId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot edit the checklist.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update.', details: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await db.eligibilityCriterion.findUnique({ where: { id: params.criterionId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Criterion not found.' }, { status: 404 });
  }

  if (parsed.data.evidenceFileId) {
    const doc = await db.companyDocumentLibrary.findUnique({ where: { id: parsed.data.evidenceFileId } });
    if (!doc) {
      return NextResponse.json({ error: 'Evidence document not found in the company library.' }, { status: 400 });
    }
  }

  const data = parsed.data;
  const updated = await db.eligibilityCriterion.update({
    where: { id: existing.id },
    data: {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.evidenceFileId !== undefined ? { evidenceFileId: data.evidenceFileId } : {}),
      ...(data.evidenceNote !== undefined ? { evidenceNote: data.evidenceNote } : {}),
      ...(data.owner !== undefined ? { owner: data.owner } : {}),
      ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
      ...(data.mandatory !== undefined ? { mandatory: data.mandatory } : {})
    }
  });

  const auditFields: [string, unknown, unknown][] = [
    ['status', existing.status, updated.status],
    ['evidenceFileId', existing.evidenceFileId, updated.evidenceFileId],
    ['evidenceNote', existing.evidenceNote, updated.evidenceNote],
    ['owner', existing.owner, updated.owner],
    ['dueDate', existing.dueDate?.toISOString() ?? null, updated.dueDate?.toISOString() ?? null],
    ['mandatory', existing.mandatory, updated.mandatory]
  ];
  for (const [fieldName, oldValue, newValue] of auditFields) {
    if (oldValue === newValue) continue;
    await recordAudit(db, {
      userId: user.id,
      tenderId: params.id,
      entityType: 'EligibilityCriterion',
      entityId: existing.id,
      fieldName,
      oldValue: oldValue === null || oldValue === undefined ? null : String(oldValue),
      newValue: newValue === null || newValue === undefined ? null : String(newValue)
    });
  }

  const verdict = await syncTenderStatusFromVerdict(params.id);

  return NextResponse.json({ criterion: updated, verdict });
}
