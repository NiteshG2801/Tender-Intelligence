import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { AssistantClient } from '@/components/assistant/AssistantClient';

export default async function AssistantPage({ params }: { params: { id: string } }) {
  const tender = await db.tender.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!tender) notFound();

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <p className="text-xs text-ink-faint">AI Assistant — Phase 2</p>
      <AssistantClient tenderId={tender.id} />
    </div>
  );
}
