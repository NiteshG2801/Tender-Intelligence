import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { ChecklistClient } from '@/components/checklist/ChecklistClient';

export default async function ChecklistPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null; // middleware already redirects unauthenticated requests

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      eligibilityCriteria: {
        include: { evidenceFile: true, sourceFile: true },
        orderBy: [{ mandatory: 'desc' }, { category: 'asc' }]
      }
    }
  });
  if (!tender) notFound();

  const libraryDocs = await db.companyDocumentLibrary.findMany({ orderBy: { createdAt: 'desc' } });

  return (
    <ChecklistClient
      tenderId={tender.id}
      criteria={tender.eligibilityCriteria.map((c) => ({
        id: c.id,
        category: c.category,
        requirementText: c.requirementText,
        clause: c.clause,
        page: c.page,
        line: c.line,
        sourceFileId: c.sourceFile?.id ?? null,
        sourceFilename: c.sourceFile?.filename ?? null,
        mandatory: c.mandatory,
        status: c.status,
        owner: c.owner,
        dueDate: c.dueDate ? c.dueDate.toISOString() : null,
        evidenceNote: c.evidenceNote,
        evidenceFileId: c.evidenceFileId,
        evidenceFileLabel: c.evidenceFile?.label ?? null
      }))}
      libraryDocs={libraryDocs.map((d) => ({ id: d.id, label: d.label, docType: d.docType }))}
      canEdit={user.role !== 'VIEWER'}
    />
  );
}
