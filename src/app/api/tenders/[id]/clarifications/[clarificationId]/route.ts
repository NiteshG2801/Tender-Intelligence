import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';

const UpdateSchema = z.object({
  questionText: z.string().min(1).optional(),
  clauseRef: z.string().nullable().optional(),
  status: z.enum(['DRAFT', 'SENT', 'ANSWERED']).optional(),
  answer: z.string().nullable().optional()
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string; clarificationId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot edit clarification questions.' }, { status: 403 });
  }

  const existing = await db.clarificationQuestion.findUnique({ where: { id: params.clarificationId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Clarification question not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update.', details: parsed.error.flatten() }, { status: 400 });
  }

  const updated = await db.clarificationQuestion.update({ where: { id: existing.id }, data: parsed.data });

  for (const key of Object.keys(parsed.data) as (keyof typeof parsed.data)[]) {
    const oldValue = (existing as Record<string, unknown>)[key];
    const newValue = (updated as Record<string, unknown>)[key];
    if (oldValue === newValue) continue;
    await recordAudit(db, {
      userId: user.id,
      tenderId: params.id,
      entityType: 'ClarificationQuestion',
      entityId: existing.id,
      fieldName: key,
      oldValue: oldValue == null ? null : String(oldValue),
      newValue: newValue == null ? null : String(newValue)
    });
  }

  return NextResponse.json({ clarification: updated });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string; clarificationId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot delete clarification questions.' }, { status: 403 });
  }

  const existing = await db.clarificationQuestion.findUnique({ where: { id: params.clarificationId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Clarification question not found.' }, { status: 404 });
  }

  await db.clarificationQuestion.delete({ where: { id: existing.id } });
  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'ClarificationQuestion',
    entityId: existing.id,
    fieldName: 'delete',
    oldValue: existing.questionText
  });
  return NextResponse.json({ ok: true });
}
