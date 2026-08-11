import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

const INLINE_VIEWABLE_MIME = new Set(['application/pdf']);

export default async function ViewTenderFilePage({ params }: { params: { id: string; fileId: string } }) {
  const file = await db.tenderFile.findUnique({
    where: { id: params.fileId },
    include: { sections: { orderBy: { sectionIndex: 'asc' } } }
  });
  if (!file || file.tenderId !== params.id) notFound();

  const downloadHref = `/api/tenders/${params.id}/files/${file.id}/download`;
  const canRenderInline = INLINE_VIEWABLE_MIME.has(file.mimeType);

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs text-ink-faint">Viewing document</p>
          <h2 className="text-lg font-semibold text-ink break-all">{file.filename}</h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href={`/tenders/${params.id}/upload`}>
            <Button size="sm" variant="ghost">
              Back to files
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
          <iframe src={`${downloadHref}?mode=inline`} title={file.filename} className="w-full h-[80vh] rounded-xl2" />
        </Card>
      ) : (
        <Card padding="md">
          <p className="text-xs text-ink-faint mb-4">
            This format can't be rendered inline in the browser, so this is the extracted text content instead — use
            "Download original" above for the exact original layout and formatting.
          </p>
          {file.sections.length === 0 ? (
            <p className="text-sm text-ink-soft">No extracted text is available for this file.</p>
          ) : (
            <div className="space-y-6 max-h-[75vh] overflow-y-auto">
              {file.sections.map((s) => (
                <div key={s.id} className="border-t border-black/5 pt-3 first:border-t-0 first:pt-0">
                  <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide mb-1">
                    {s.pageNumber ? `Page ${s.pageNumber}` : `Section ${s.sectionIndex + 1}`}
                    {s.heading ? ` — ${s.heading}` : ''}
                  </p>
                  <p className="text-sm text-ink whitespace-pre-wrap">{s.text}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
