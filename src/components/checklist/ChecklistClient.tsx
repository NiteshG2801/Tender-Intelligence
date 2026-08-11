'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { computeEligibilityVerdict, type VerdictResult } from '@/lib/verdict';
import { InlineUploadForm } from '@/components/library/InlineUploadForm';

export interface CriterionRow {
  id: string;
  category: string;
  requirementText: string;
  clause: string | null;
  page: number | null;
  line: number | null;
  sourceFileId: string | null;
  sourceFilename: string | null;
  mandatory: boolean;
  status: string;
  owner: string | null;
  dueDate: string | null;
  evidenceNote: string | null;
  evidenceFileId: string | null;
  evidenceFileLabel: string | null;
}

interface LibraryDoc {
  id: string;
  label: string;
  docType: string;
}

const STATUS_OPTIONS = ['UNKNOWN', 'PASS', 'CONDITIONAL_PASS', 'FAIL', 'CLARIFICATION_REQUIRED'];

export function ChecklistClient({
  tenderId,
  criteria: initialCriteria,
  libraryDocs,
  canEdit
}: {
  tenderId: string;
  criteria: CriterionRow[];
  libraryDocs: LibraryDoc[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [criteria, setCriteria] = useState(initialCriteria);
  const [libraryDocsList, setLibraryDocsList] = useState(libraryDocs);
  const [mandatoryFilter, setMandatoryFilter] = useState<'all' | 'mandatory' | 'desirable'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAllReasons, setShowAllReasons] = useState(false);
  const [search, setSearch] = useState('');
  const [addingEvidenceFor, setAddingEvidenceFor] = useState<string | null>(null);

  const verdict: VerdictResult = useMemo(
    () =>
      computeEligibilityVerdict(
        criteria.map((c) => ({ id: c.id, category: c.category, requirementText: c.requirementText, mandatory: c.mandatory, status: c.status }))
      ),
    [criteria]
  );

  const filtered = criteria.filter((c) => {
    if (mandatoryFilter === 'mandatory' && !c.mandatory) return false;
    if (mandatoryFilter === 'desirable' && c.mandatory) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (search.trim() && !c.requirementText.toLowerCase().includes(search.trim().toLowerCase()) && !c.category.toLowerCase().includes(search.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const grouped = filtered.reduce<Record<string, CriterionRow[]>>((acc, c) => {
    (acc[c.category] ??= []).push(c);
    return acc;
  }, {});

  async function saveCriterion(id: string, patch: Record<string, unknown>) {
    setSavingId(id);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/checklist/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (res.ok) {
        setCriteria((prev) =>
          prev.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...patch,
                  evidenceFileLabel:
                    'evidenceFileId' in patch
                      ? libraryDocsList.find((d) => d.id === patch.evidenceFileId)?.label ?? null
                      : c.evidenceFileLabel
                }
              : c
          )
        );
        // Re-fetches the shared TenderLayout status/ready-to-submit badges so
        // they can't go stale after a PATCH that may have changed the
        // eligibility verdict.
        router.refresh();
      } else {
        alert(data.error ?? 'Failed to save.');
      }
    } finally {
      setSavingId(null);
    }
  }

  const verdictTone = verdict.verdict === 'ELIGIBLE' ? 'pass' : verdict.verdict === 'NOT_ELIGIBLE' ? 'fail' : 'conditional';

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <Card variant="raised" padding="md">
        <div className="flex items-center gap-3 mb-3">
          <Badge tone={verdictTone as 'pass' | 'fail' | 'conditional'} className="text-sm px-4 py-1.5">
            {verdict.verdict.replace(/_/g, ' ')}
          </Badge>
          <span className="text-sm text-ink-soft">
            {verdict.verdict === 'ELIGIBLE'
              ? 'Every mandatory criterion has verified evidence attached.'
              : `${verdict.openMandatoryItems.length + verdict.failedMandatoryItems.length} mandatory item(s) still need attention.`}
          </span>
        </div>
        {verdict.verdict !== 'ELIGIBLE' && verdict.reasons.length > 0 && (
          <ul className="list-disc list-inside text-sm text-ink-soft space-y-1">
            {(showAllReasons ? verdict.reasons : verdict.reasons.slice(0, 8)).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
            {!showAllReasons && verdict.reasons.length > 8 && (
              <li>
                <button type="button" className="text-accent-600 hover:underline" onClick={() => setShowAllReasons(true)}>
                  …and {verdict.reasons.length - 8} more
                </button>
              </li>
            )}
          </ul>
        )}
        <p className="text-xs text-ink-faint mt-3">
          This tool supports your bid/no-bid decision — it does not guarantee that the tender will be awarded.
        </p>
      </Card>

      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <Label>Search</Label>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search requirement or category…" className="w-64" />
        </div>
        <div>
          <Label>Mandatory filter</Label>
          <Select value={mandatoryFilter} onChange={(e) => setMandatoryFilter(e.target.value as typeof mandatoryFilter)}>
            <option value="all">All</option>
            <option value="mandatory">Mandatory only</option>
            <option value="desirable">Desirable only</option>
          </Select>
        </div>
        <div>
          <Label>Status filter</Label>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>
        </div>
        <div className="text-sm text-ink-faint pb-2.5">
          Showing {filtered.length} of {criteria.length}
        </div>
      </div>

      {Object.keys(grouped).length === 0 && (
        <Card padding="lg" className="text-center text-ink-soft">
          No criteria match this filter. Run analysis on the tender's Upload page if the checklist is empty.
        </Card>
      )}

      {Object.entries(grouped).map(([category, rows]) => (
        <div key={category} className="space-y-3">
          <h2 className="text-sm font-semibold text-ink-soft uppercase tracking-wide">{category}</h2>
          {rows.map((c) => (
            <Card key={c.id} padding="md" className={savingId === c.id ? 'opacity-70' : undefined}>
              <div className="flex items-start justify-between gap-4 mb-2">
                <p className="text-sm text-ink flex-1">{c.requirementText}</p>
                <div className="flex items-center gap-2 shrink-0">
                  {c.mandatory ? (
                    <span className="inline-flex items-center rounded-full bg-ink px-3 py-1 text-xs font-semibold tracking-wide text-white">
                      MANDATORY
                    </span>
                  ) : (
                    <Badge tone="neutral">DESIRABLE</Badge>
                  )}
                  <StatusBadge status={c.status} />
                </div>
              </div>
              <p className="text-xs text-ink-faint mb-4">
                Source: {c.sourceFilename ?? c.clause ?? 'Not sectioned'}
                {c.page ? `, p.${c.page}` : ''}
                {c.line ? `, line ${c.line}` : ''}
                {c.sourceFileId && (
                  <>
                    {' '}
                    ·{' '}
                    <Link href={`/tenders/${tenderId}/files/${c.sourceFileId}/view`} className="text-accent-600 hover:underline">
                      View source
                    </Link>
                  </>
                )}
              </p>

              {canEdit && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <Label>Status</Label>
                    <Select value={c.status} onChange={(e) => saveCriterion(c.id, { status: e.target.value })}>
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Evidence (company library)</Label>
                    <div className="flex gap-2">
                      <Select
                        className="flex-1"
                        value={c.evidenceFileId ?? ''}
                        onChange={(e) => saveCriterion(c.id, { evidenceFileId: e.target.value || null })}
                      >
                        <option value="">— none —</option>
                        {libraryDocsList.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label} ({d.docType})
                          </option>
                        ))}
                      </Select>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setAddingEvidenceFor(addingEvidenceFor === c.id ? null : c.id)}
                      >
                        Add document
                      </Button>
                    </div>
                    {addingEvidenceFor === c.id && (
                      <div className="mt-2">
                        <InlineUploadForm
                          onCancel={() => setAddingEvidenceFor(null)}
                          onUploaded={(doc) => {
                            setLibraryDocsList((prev) => [doc, ...prev]);
                            setAddingEvidenceFor(null);
                            saveCriterion(c.id, { evidenceFileId: doc.id });
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <Label>Owner</Label>
                    <Input
                      defaultValue={c.owner ?? ''}
                      placeholder="Assigned to"
                      onBlur={(e) => e.target.value !== (c.owner ?? '') && saveCriterion(c.id, { owner: e.target.value || null })}
                    />
                  </div>
                  <div>
                    <Label>Due date</Label>
                    <Input
                      type="date"
                      defaultValue={c.dueDate ? c.dueDate.slice(0, 10) : ''}
                      onBlur={(e) => saveCriterion(c.id, { dueDate: e.target.value || null })}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <Label>Evidence note</Label>
                    <Textarea
                      defaultValue={c.evidenceNote ?? ''}
                      rows={2}
                      placeholder="Notes on how this requirement is met…"
                      onBlur={(e) => e.target.value !== (c.evidenceNote ?? '') && saveCriterion(c.id, { evidenceNote: e.target.value || null })}
                    />
                  </div>
                </div>
              )}
              {!canEdit && c.evidenceFileLabel && (
                <p className="text-xs text-ink-soft">Evidence on file: {c.evidenceFileLabel}</p>
              )}
            </Card>
          ))}
        </div>
      ))}
    </div>
  );
}
