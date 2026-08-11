import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { getObjectBuffer } from '@/lib/storage/s3';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: { id: string; filledFormId: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const record = await db.filledFormOutput.findUnique({ where: { id: params.filledFormId } });
  if (!record || record.tenderId !== params.id) {
    return NextResponse.json({ error: 'Filled form not found.' }, { status: 404 });
  }

  const buffer = await getObjectBuffer(record.storageKey);
  const disposition = req.nextUrl.searchParams.get('mode') === 'inline' ? 'inline' : 'attachment';

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': record.mimeType,
      'Content-Disposition': `${disposition}; filename="${record.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
    }
  });
}
