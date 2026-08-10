import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { computeEligibilityVerdict } from '@/lib/verdict';
import { ReportClient } from '@/components/report/ReportClient';

export default async function ReportPage({ params }: { params: { id: string } }) {
  const tender = await db.tender.findUnique({
    where: { id: params.id },
    include: {
      eligibilityCriteria: true,
      submissionDocuments: true,
      riskItems: true
    }
  });
  if (!tender) notFound();

  const verdict = computeEligibilityVerdict(tender.eligibilityCriteria);
  const mandatoryCriteria = tender.eligibilityCriteria.filter((c) => c.mandatory);
  const mandatoryDocs = tender.submissionDocuments.filter((d) => d.mandatory);
  const openMandatoryCriteria = mandatoryCriteria.filter((c) => c.status !== 'PASS');
  const openMandatoryDocs = mandatoryDocs.filter((d) => d.status !== 'READY' && d.status !== 'SUBMITTED');

  const riskCounts = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((level) => ({
    level,
    count: tender.riskItems.filter((r) => r.riskLevel === level).length
  }));

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <p className="text-xs text-ink-faint">Report &amp; Export — Phase 6</p>
      <ReportClient
        tenderId={tender.id}
        verdict={verdict.verdict}
        readyToSubmit={tender.readyToSubmit}
        mandatoryCriteriaTotal={mandatoryCriteria.length}
        mandatoryCriteriaOpen={openMandatoryCriteria.length}
        mandatoryDocsTotal={mandatoryDocs.length}
        mandatoryDocsOpen={openMandatoryDocs.length}
        riskCounts={riskCounts}
      />
    </div>
  );
}
