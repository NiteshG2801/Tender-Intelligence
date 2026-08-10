import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';

const CreateRiskSchema = z.object({
  description: z.string().min(1),
  riskLevel: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  mitigation: z.string().optional(),
  owner: z.string().optional()
});

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  const risks = await db.riskItem.findMany({ where: { tenderId: params.id }, orderBy: { riskLevel: 'asc' } });
  return NextResponse.json({ risks });
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot add risks.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateRiskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid risk.', details: parsed.error.flatten() }, { status: 400 });
  }

  const risk = await db.riskItem.create({ data: { tenderId: params.id, ...parsed.data } });

  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'RiskItem',
    entityId: risk.id,
    fieldName: 'create',
    newValue: risk.description
  });

  return NextResponse.json({ risk }, { status: 201 });
}
