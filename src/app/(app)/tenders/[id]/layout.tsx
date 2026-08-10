import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { TenderStatusBadge, Badge } from '@/components/ui/Badge';
import { TenderTabs } from '@/components/layout/TenderTabs';

export default async function TenderLayout({ children, params }: { children: React.ReactNode; params: { id: string } }) {
  const tender = await db.tender.findUnique({
    where: { id: params.id },
    select: { id: true, title: true, number: true, authority: true, status: true, readyToSubmit: true }
  });
  if (!tender) notFound();

  return (
    <div className="pb-16">
      <div className="max-w-5xl mx-auto px-6 pt-8 pb-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-semibold text-ink">{tender.title}</h1>
            <p className="text-sm text-ink-soft">
              {tender.number ? `Tender No. ${tender.number}` : 'No tender number recorded'}
              {tender.authority ? ` · ${tender.authority}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <TenderStatusBadge status={tender.status} />
            {tender.readyToSubmit && <Badge tone="pass">READY TO SUBMIT GATE MET</Badge>}
          </div>
        </div>
      </div>
      <div className="mb-6">
        <TenderTabs tenderId={tender.id} />
      </div>
      {children}
    </div>
  );
}
