import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, requireRoleOrResponse } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';

const CreateTenderSchema = z.object({
  title: z.string().min(1),
  number: z.string().optional(),
  authority: z.string().optional(),
  issueDate: z.string().optional(),
  estimatedValue: z.string().optional()
});

export async function GET() {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const tenders = await db.tender.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: {
        select: { files: true, eligibilityCriteria: true, submissionDocuments: true }
      }
    }
  });

  return NextResponse.json({ tenders });
}

export async function POST(req: NextRequest) {
  const auth = await requireRoleOrResponse('REVIEWER', 'Viewers cannot create tenders.');
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const body = await req.json().catch(() => null);
  const parsed = CreateTenderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid tender details.', details: parsed.error.flatten() }, { status: 400 });
  }

  const tender = await db.tender.create({ data: parsed.data });
  await recordAudit(db, {
    userId: user.id,
    tenderId: tender.id,
    entityType: 'Tender',
    entityId: tender.id,
    fieldName: 'create',
    newValue: tender.title
  });
  return NextResponse.json({ tender }, { status: 201 });
}
