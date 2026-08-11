import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { getObjectBuffer } from '@/lib/storage/s3';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: { id: string; fileId: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const file = await db.tenderFile.findUnique({ where: { id: params.fileId } });
  if (!file || file.tenderId !== params.id) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 });
  }

  const buffer = await getObjectBuffer(file.storageKey);
  const disposition = _req.nextUrl.searchParams.get('mode') === 'inline' ? 'inline' : 'attachment';

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `${disposition}; filename="${file.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
    }
  });
}
