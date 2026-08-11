import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { mimeFromFilename } from '@/lib/parsing/mime';

export default async function ViewLibraryDocPage({ params }: { params: { id: string } }) {
  const doc = await db.companyDocumentLibrary.findUnique({ where: { id: params.id } });
  if (!doc) notFound();

  const downloadHref = `/api/library/${doc.id}/download`;
  const canRenderInline = mimeFromFilename(doc.filename) === 'application/pdf';

  return (
    <main className="max-w-5xl mx-auto px-6 py-10 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs text-ink-faint">Viewing company library document</p>
          <h2 className="text-lg font-semibold text-ink break-all">{doc.label}</h2>
          <p className="text-xs text-ink-soft">
            {doc.docType} — {doc.filename}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href="/library">
            <Button size="sm" variant="ghost">
              Back to library
            </Button>
          </Link>
          <a href={downloadHref}>
            <Button size="sm" variant="secondary">
              Download original
            </Button>
          </a>
        </div>
      </div>

      {canRenderInline ? (
        <Card padding="sm" className="overflow-hidden">
          <iframe src={`${downloadHref}?mode=inline`} title={doc.filename} className="w-full h-[80vh] rounded-xl2" />
        </Card>
      ) : (
        <Card padding="md">
          <p className="text-sm text-ink-soft">
            This format can't be previewed inline in the browser — use "Download original" above to open it.
          </p>
        </Card>
      )}
    </main>
  );
}
