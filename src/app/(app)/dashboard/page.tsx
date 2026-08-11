import Link from 'next/link';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { TenderStatusBadge } from '@/components/ui/Badge';
import { guessDateFromText, daysUntil } from '@/lib/dateGuess';
import { DeleteTenderButton } from '@/components/dashboard/DeleteTenderButton';

interface DeadlineDisplay {
  text: string;
  tone: 'urgent' | 'normal' | 'faint';
}

/**
 * Never invents a deadline: NOT_MENTIONED / missing means "not available",
 * and a CLARIFICATION_REQUIRED (conflicting values found across documents)
 * is surfaced as a conflict rather than silently picking one side.
 */
function describeDeadline(field: { value: string | null; status: string } | undefined, now: Date): DeadlineDisplay {
  if (!field || field.status === 'NOT_MENTIONED' || !field.value) {
    return { text: 'Submission deadline not available', tone: 'faint' };
  }
  if (field.status === 'CLARIFICATION_REQUIRED') {
    return { text: 'Conflicting deadlines found in documents — needs review', tone: 'urgent' };
  }

  const guessed = guessDateFromText(field.value);
  if (!guessed) {
    return { text: `Submission deadline: ${field.value}`, tone: 'normal' };
  }

  const remaining = daysUntil(guessed, now);
  if (remaining < 0) return { text: 'Submission deadline passed', tone: 'urgent' };
  if (remaining === 0) return { text: 'Due today', tone: 'urgent' };
  if (remaining === 1) return { text: '1 day remaining', tone: 'urgent' };
  return { text: `${remaining} days remaining`, tone: remaining < 7 ? 'urgent' : 'normal' };
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const canDelete = user?.role === 'ADMIN' || user?.role === 'BID_MANAGER';

  const tenders = await db.tender.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { eligibilityCriteria: true, submissionDocuments: true, files: true } },
      extractedFields: {
        where: { fieldKey: 'submissionDeadline', supersededById: null },
        take: 1,
        select: { value: true, status: true }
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
          const deadline = describeDeadline(t.extractedFields[0], now);

          return (
            <Link key={t.id} href={`/tenders/${t.id}/upload`}>
              <Card padding="md" className="h-full hover:shadow-raised transition-shadow cursor-pointer">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-sm font-semibold text-ink line-clamp-2">{t.title}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <TenderStatusBadge status={t.status} />
                    {canDelete && <DeleteTenderButton tenderId={t.id} tenderTitle={t.title} />}
                  </div>
                </div>
                <p className="text-xs text-ink-soft mb-3">
                  {t.number ? `No. ${t.number}` : 'No tender number'}
                  {t.authority ? ` · ${t.authority}` : ''}
                </p>
                <div className="flex items-center gap-4 text-xs text-ink-faint">
                  <span>{t._count.files} file(s)</span>
                  <span>{t._count.eligibilityCriteria} criteria</span>
                  <span>{t._count.submissionDocuments} documents</span>
                </div>
                <p
                  className={
                    'text-xs mt-2 border-t border-black/5 pt-2 font-semibold ' +
                    (deadline.tone === 'urgent'
                      ? 'text-status-fail-fg'
                      : deadline.tone === 'faint'
                        ? 'text-ink-faint font-normal'
                        : 'text-ink-soft')
                  }
                >
                  {deadline.text}
                </p>
                {t.readyToSubmit && <p className="text-xs text-status-pass-fg font-semibold mt-2">Ready-to-submit gate met</p>}
              </Card>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
