import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';

const UpdateSchema = z.object({
  description: z.string().min(1).optional(),
  riskLevel: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).optional(),
  mitigation: z.string().nullable().optional(),
  owner: z.string().nullable().optional()
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string; riskId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot edit risks.' }, { status: 403 });
  }

  const existing = await db.riskItem.findUnique({ where: { id: params.riskId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Risk not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update.', details: parsed.error.flatten() }, { status: 400 });
  }

  const updated = await db.riskItem.update({ where: { id: existing.id }, data: parsed.data });

  for (const key of Object.keys(parsed.data) as (keyof typeof parsed.data)[]) {
    const oldValue = (existing as Record<string, unknown>)[key];
    const newValue = (updated as Record<string, unknown>)[key];
    if (oldValue === newValue) continue;
    await recordAudit(db, {
      userId: user.id,
      tenderId: params.id,
      entityType: 'RiskItem',
      entityId: existing.id,
      fieldName: key,
      oldValue: oldValue == null ? null : String(oldValue),
      newValue: newValue == null ? null : String(newValue)
    });
  }

  return NextResponse.json({ risk: updated });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string; riskId: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'BID_MANAGER')) {
    return NextResponse.json({ error: 'Only a bid manager or admin can remove a risk item.' }, { status: 403 });
  }

  const existing = await db.riskItem.findUnique({ where: { id: params.riskId } });
  if (!existing || existing.tenderId !== params.id) {
    return NextResponse.json({ error: 'Risk not found.' }, { status: 404 });
  }

  await db.riskItem.delete({ where: { id: existing.id } });
  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'RiskItem',
    entityId: existing.id,
    fieldName: 'delete',
    oldValue: existing.description
  });

  return NextResponse.json({ ok: true });
}
