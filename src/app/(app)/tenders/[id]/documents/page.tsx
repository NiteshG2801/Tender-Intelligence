import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { DocumentsClient } from '@/components/documents/DocumentsClient';

export default async function DocumentsPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      submissionDocuments: {
        include: { sourceFile: true, mappedCompanyFile: true },
        orderBy: [{ mandatory: 'desc' }, { name: 'asc' }]
      }
    }
  });
  if (!tender) notFound();

  const libraryDocs = await db.companyDocumentLibrary.findMany({ orderBy: { createdAt: 'desc' } });

  return (
    <DocumentsClient
      tenderId={tender.id}
      readyToSubmit={tender.readyToSubmit}
      canEdit={user.role !== 'VIEWER'}
      libraryDocs={libraryDocs.map((d) => ({ id: d.id, label: d.label, docType: d.docType }))}
      documents={tender.submissionDocuments.map((d) => ({
        id: d.id,
        name: d.name,
        formatSpec: d.formatSpec,
        mandatory: d.mandatory,
        status: d.status,
        owner: d.owner,
        dueDate: d.dueDate ? d.dueDate.toISOString() : null,
        clause: d.clause,
        page: d.page,
        sourceFilename: d.sourceFile?.filename ?? null,
        mappedCompanyFileId: d.mappedCompanyFileId,
        mappedCompanyFileLabel: d.mappedCompanyFile?.label ?? null,
        mappingConfirmed: d.mappingConfirmed
      }))}
    />
  );
}
