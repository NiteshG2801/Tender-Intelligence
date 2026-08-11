import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { UploadClient } from '@/components/upload/UploadClient';

export default async function UploadPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      files: {
        include: { sections: { orderBy: { sectionIndex: 'asc' } } },
        orderBy: { uploadedAt: 'asc' }
      }
    }
  });
  if (!tender) notFound();

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <UploadClient
        tenderId={tender.id}
        canEdit={user.role !== 'VIEWER'}
        initialFiles={tender.files.map((f) => ({
          id: f.id,
          filename: f.filename,
          mimeType: f.mimeType,
          isAddendum: f.isAddendum,
          addendumSeq: f.addendumSeq,
          parseStatus: f.parseStatus,
          parseError: f.parseError,
          sections: f.sections.map((s) => ({
            sectionIndex: s.sectionIndex,
            pageNumber: s.pageNumber,
            heading: s.heading,
            text: s.text,
            charCount: s.charCount,
            needsOcrReview: s.needsOcrReview,
            ocrApplied: s.ocrApplied
          }))
        }))}
      />
    </div>
  );
}
