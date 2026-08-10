import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      files: { orderBy: { uploadedAt: 'asc' } },
      extractedFields: { include: { sourceFile: true, supersededBy: true }, orderBy: { fieldKey: 'asc' } },
      eligibilityCriteria: { include: { sourceFile: true, evidenceFile: true }, orderBy: [{ mandatory: 'desc' }, { category: 'asc' }] },
      submissionDocuments: { include: { sourceFile: true, mappedCompanyFile: true }, orderBy: [{ mandatory: 'desc' }, { name: 'asc' }] },
      riskItems: { include: { sourceFile: true }, orderBy: { riskLevel: 'asc' } },
      clarifications: { orderBy: { createdAt: 'desc' } }
    }
  });

  if (!tender) {
    return NextResponse.json({ error: 'Tender not found.' }, { status: 404 });
  }

  return NextResponse.json({ tender });
}
