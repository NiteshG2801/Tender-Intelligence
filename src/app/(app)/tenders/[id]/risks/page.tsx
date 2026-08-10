import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { RisksClient } from '@/components/risks/RisksClient';

export default async function RisksPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;

  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      riskItems: { orderBy: { riskLevel: 'asc' } },
      clarifications: { orderBy: { createdAt: 'desc' } }
    }
  });
  if (!tender) notFound();

  return (
    <RisksClient
      tenderId={tender.id}
      canEdit={user.role !== 'VIEWER'}
      canDelete={user.role === 'ADMIN' || user.role === 'BID_MANAGER'}
      risks={tender.riskItems.map((r) => ({
        id: r.id,
        description: r.description,
        clause: r.clause,
        page: r.page,
        riskLevel: r.riskLevel,
        mitigation: r.mitigation,
        owner: r.owner
      }))}
      clarifications={tender.clarifications.map((c) => ({
        id: c.id,
        questionText: c.questionText,
        clauseRef: c.clauseRef,
        status: c.status,
        answer: c.answer
      }))}
    />
  );
}
