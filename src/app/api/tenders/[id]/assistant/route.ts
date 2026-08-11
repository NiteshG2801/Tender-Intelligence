import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { answerQuestion } from '@/lib/assistant/assistant';

export const runtime = 'nodejs';

const AskSchema = z.object({
  question: z.string().min(1).max(1000)
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const tender = await db.tender.findUnique({ where: { id: params.id } });
  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = AskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'A question is required.' }, { status: 400 });
  }

  try {
    const result = await answerQuestion(tender.id, parsed.data.question);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: `The AI Assistant hit an unexpected error: ${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
