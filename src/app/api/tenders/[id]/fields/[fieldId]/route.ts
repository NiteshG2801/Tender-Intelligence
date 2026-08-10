import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';
import { normalizeValue } from '@/lib/engine/textUtils';

const UpdateSchema = z.object({
  status: z.enum(['CONFIRMED', 'NEEDS_REVIEW', 'NOT_MENTIONED', 'CLARIFICATION_REQUIRED']).optional(),
  value: z.string().nullable().optional()
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string; fieldId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot edit extracted fields.' }, { status: 403 });
  }

  const existing = await db.extractedField.findUnique({ where: { id: params.fieldId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Field not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update.', details: parsed.error.flatten() }, { status: 400 });
  }
  const { status, value } = parsed.data;

  const valueChanged = value !== undefined && normalizeValue(value ?? '') !== normalizeValue(existing.value ?? '');

  if (!valueChanged) {
    const updated = await db.extractedField.update({
      where: { id: existing.id },
      data: { ...(status !== undefined ? { status } : {}) }
    });
    if (status && status !== existing.status) {
      await recordAudit(db, {
        userId: user.id,
        tenderId: params.id,
        entityType: 'ExtractedField',
        entityId: existing.id,
        fieldName: 'status',
        oldValue: existing.status,
        newValue: updated.status
      });
    }
    return NextResponse.json({ field: updated });
  }

  // Value was manually corrected by a human — kept as a supersession, same
  // mechanism used for addenda, so the original AI-extracted value is never
  // silently overwritten (Mandatory Analysis Rule 9's spirit applied to
  // human correction too).
  const created = await db.extractedField.create({
    data: {
      tenderId: params.id,
      fieldKey: existing.fieldKey,
      fieldLabel: existing.fieldLabel,
      value: value ?? null,
      sourceFileId: null,
      page: null,
      clause: `Manually entered/corrected by ${user.name}`,
      status: status ?? 'CONFIRMED'
    }
  });
  await db.extractedField.update({ where: { id: existing.id }, data: { supersededById: created.id } });

  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'ExtractedField',
    entityId: existing.id,
    fieldName: 'value',
    oldValue: existing.value,
    newValue: created.value
  });

  return NextResponse.json({ field: created, superseded: existing.id });
}
