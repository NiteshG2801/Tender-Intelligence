import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth/session';
import { generateReportWorkbook } from '@/lib/excel/report';
import { db } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const tender = await db.tender.findUnique({ where: { id: params.id }, select: { title: true } });
  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  const buffer = await generateReportWorkbook(params.id);
  const safeName = tender.title.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${safeName || 'tender'}-report.xlsx"`
    }
  });
}
