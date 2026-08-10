import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { LibraryClient } from '@/components/library/LibraryClient';

export default async function LibraryPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const documents = await db.companyDocumentLibrary.findMany({ orderBy: { createdAt: 'desc' } });

  return (
    <LibraryClient
      canEdit={user.role !== 'VIEWER'}
      canDelete={user.role === 'ADMIN' || user.role === 'BID_MANAGER'}
      documents={documents.map((d) => ({
        id: d.id,
        docType: d.docType,
        label: d.label,
        filename: d.filename,
        issueDate: d.issueDate ? d.issueDate.toISOString() : null,
        expiryDate: d.expiryDate ? d.expiryDate.toISOString() : null
      }))}
    />
  );
}
