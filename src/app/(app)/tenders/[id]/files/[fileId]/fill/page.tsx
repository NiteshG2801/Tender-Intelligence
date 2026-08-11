import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { Button } from '@/components/ui/Button';
import { FormFillClient } from '@/components/formFill/FormFillClient';

export default async function FillFormPage({ params }: { params: { id: string; fileId: string } }) {
  const file = await db.tenderFile.findUnique({ where: { id: params.fileId } });
  if (!file || file.tenderId !== params.id) notFound();

  return (
    <div className="max-w-3xl mx-auto px-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs text-ink-faint">Fill in form / annexure</p>
          <h2 className="text-lg font-semibold text-ink break-all">{file.filename}</h2>
        </div>
        <Link href={`/tenders/${params.id}/upload`}>
          <Button size="sm" variant="ghost">
            Back to files
          </Button>
        </Link>
      </div>
      <FormFillClient tenderId={params.id} fileId={file.id} filename={file.filename} />
    </div>
  );
}
