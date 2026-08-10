import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser, roleAtLeast } from '@/lib/auth/session';
import { recordAudit } from '@/lib/audit';

const CreateSchema = z.object({
  questionText: z.string().min(1),
  clauseRef: z.string().optional()
});

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  const clarifications = await db.clarificationQuestion.findMany({ where: { tenderId: params.id }, orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ clarifications });
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }
  if (!roleAtLeast(user.role, 'REVIEWER')) {
    return NextResponse.json({ error: 'Viewers cannot draft clarification questions.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid question.', details: parsed.error.flatten() }, { status: 400 });
  }

  const clarification = await db.clarificationQuestion.create({ data: { tenderId: params.id, ...parsed.data } });

  await recordAudit(db, {
    userId: user.id,
    tenderId: params.id,
    entityType: 'ClarificationQuestion',
    entityId: clarification.id,
    fieldName: 'create',
    newValue: clarification.questionText
  });

  return NextResponse.json({ clarification }, { status: 201 });
}
