import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { getObjectBuffer } from '@/lib/storage/s3';
import { mimeFromFilename } from '@/lib/parsing/mime';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const doc = await db.companyDocumentLibrary.findUnique({ where: { id: params.id } });
  if (!doc) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  const buffer = await getObjectBuffer(doc.storageKey);
  const disposition = _req.nextUrl.searchParams.get('mode') === 'inline' ? 'inline' : 'attachment';

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': mimeFromFilename(doc.filename),
      'Content-Disposition': `${disposition}; filename="${doc.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
    }
  });
}
