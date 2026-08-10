import Link from 'next/link';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { TenderStatusBadge } from '@/components/ui/Badge';
import { guessDateFromText, daysUntil } from '@/lib/dateGuess';

export default async function DashboardPage() {
  const tenders = await db.tender.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { eligibilityCriteria: true, submissionDocuments: true } },
      extractedFields: {
        where: { fieldKey: 'submissionDeadline', supersededById: null },
        take: 1
      }
    }
  });

  const now = new Date();

  return (
    <main className="max-w-6xl mx-auto px-6 py-10 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Tenders</h1>
          <p className="text-sm text-ink-soft">Every tender your team is tracking, from upload through submission.</p>
        </div>
        <Link href="/tenders/new">
          <Button variant="primary">+ New tender</Button>
        </Link>
      </div>

      {tenders.length === 0 && (
        <Card padding="lg" className="text-center text-ink-soft">
          No tenders yet. Create one to start uploading documents.
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {tenders.map((t) => {
          const deadlineText = t.extractedFields[0]?.value ?? null;
          const guessedDate = guessDateFromText(deadlineText);
          const remaining = guessedDate ? daysUntil(guessedDate, now) : null;

          return (
            <Link key={t.id} href={`/tenders/${t.id}/upload`}>
              <Card padding="md" className="h-full hover:shadow-raised transition-shadow cursor-pointer">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-sm font-semibold text-ink line-clamp-2">{t.title}</p>
                  <TenderStatusBadge status={t.status} />
                </div>
                <p className="text-xs text-ink-soft mb-3">
                  {t.number ? `No. ${t.number}` : 'No tender number'}
                  {t.authority ? ` · ${t.authority}` : ''}
                </p>
                <div className="flex items-center gap-4 text-xs text-ink-faint">
                  <span>{t._count.eligibilityCriteria} criteria</span>
                  <span>{t._count.submissionDocuments} documents</span>
                </div>
                {deadlineText && (
                  <p className="text-xs text-ink-faint mt-2 border-t border-black/5 pt-2">
                    Submission deadline: {deadlineText}
                    {remaining !== null && (
                      <span className={remaining < 7 ? ' text-status-fail-fg font-semibold' : ' text-ink-soft'}>
                        {' '}
                        (~{remaining >= 0 ? `${remaining}d left` : 'past'})
                      </span>
                    )}
                  </p>
                )}
                {t.readyToSubmit && <p className="text-xs text-status-pass-fg font-semibold mt-2">Ready-to-submit gate met</p>}
              </Card>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
