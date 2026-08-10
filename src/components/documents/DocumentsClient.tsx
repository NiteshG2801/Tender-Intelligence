'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge, DocumentStatusBadge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';

interface DocRow {
  id: string;
  name: string;
  formatSpec: string | null;
  mandatory: boolean;
  status: string;
  owner: string | null;
  dueDate: string | null;
  clause: string | null;
  page: number | null;
  sourceFilename: string | null;
  mappedCompanyFileId: string | null;
  mappedCompanyFileLabel: string | null;
  mappingConfirmed: boolean;
}

interface LibraryDoc {
  id: string;
  label: string;
  docType: string;
}

const STATUS_OPTIONS = ['COMPANY_INPUT_REQUIRED', 'IN_PROGRESS', 'READY', 'SUBMITTED'];

export function DocumentsClient({
  tenderId,
  documents: initialDocs,
  libraryDocs,
  canEdit,
  readyToSubmit
}: {
  tenderId: string;
  documents: DocRow[];
  libraryDocs: LibraryDoc[];
  canEdit: boolean;
  readyToSubmit: boolean;
}) {
  const router = useRouter();
  const [documents, setDocuments] = useState(initialDocs);
  const [mandatoryFilter, setMandatoryFilter] = useState<'all' | 'mandatory' | 'desirable'>('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const mandatoryDocs = documents.filter((d) => d.mandatory);
  const doneCount = mandatoryDocs.filter((d) => d.status === 'READY' || d.status === 'SUBMITTED').length;
  const progressPct = mandatoryDocs.length ? (doneCount / mandatoryDocs.length) * 100 : 0;

  const filtered = useMemo(
    () =>
      documents.filter((d) => {
        if (mandatoryFilter === 'mandatory' && !d.mandatory) return false;
        if (mandatoryFilter === 'desirable' && d.mandatory) return false;
        if (statusFilter !== 'all' && d.status !== statusFilter) return false;
        return true;
      }),
    [documents, mandatoryFilter, statusFilter]
  );

  async function patchDoc(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/tenders/${tenderId}/documents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    const data = await res.json();
    if (res.ok) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                ...patch,
                mappedCompanyFileLabel:
                  'mappedCompanyFileId' in patch
                    ? libraryDocs.find((l) => l.id === patch.mappedCompanyFileId)?.label ?? null
                    : d.mappedCompanyFileLabel,
                mappingConfirmed: data.document.mappingConfirmed
              }
            : d
        )
      );
      // Re-fetches the server-rendered readyToSubmit prop (and the shared
      // TenderLayout status badge) so they can't go stale after a PATCH that
      // may have flipped the ready-to-submit gate.
      router.refresh();
    } else {
      alert(data.error ?? 'Failed to save.');
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-6">
      <p className="text-xs text-ink-faint">Submission Document Tracker — Phase 5</p>

      <Card padding="md">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-ink-soft">
            {doneCount} / {mandatoryDocs.length} mandatory documents ready or submitted
          </span>
          <Badge tone={readyToSubmit ? 'pass' : 'unknown'}>{readyToSubmit ? 'READY TO SUBMIT' : 'NOT YET READY'}</Badge>
        </div>
        <ProgressBar value={progressPct} />
        {!readyToSubmit && (
          <p className="text-xs text-ink-faint mt-2">
            This is not a "ready to submit" clearance — it only reflects mandatory document + eligibility status recorded so
            far. Every mandatory item must be independently verified with evidence attached first.
          </p>
        )}
      </Card>

      <div className="flex flex-wrap gap-3 items-end">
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
          Showing {filtered.length} of {documents.length}
        </div>
      </div>

      {filtered.length === 0 && (
        <Card padding="lg" className="text-center text-ink-soft">
          No documents match this filter. Run analysis on the Upload page if the tracker is empty.
        </Card>
      )}

      {filtered.map((d) => (
        <Card key={d.id} padding="md">
          <div className="flex items-start justify-between gap-4 mb-1">
            <p className="text-sm font-semibold text-ink">{d.name}</p>
            <div className="flex items-center gap-2 shrink-0">
              {d.mandatory ? (
                <span className="inline-flex items-center rounded-full bg-ink px-3 py-1 text-xs font-semibold tracking-wide text-white">
                  MANDATORY
                </span>
              ) : (
                <Badge tone="neutral">DESIRABLE</Badge>
              )}
              <DocumentStatusBadge status={d.status} />
            </div>
          </div>
          {d.formatSpec && <p className="text-xs text-ink-soft mb-1">Format: {d.formatSpec}</p>}
          <p className="text-xs text-ink-faint mb-4">
            Source: {d.sourceFilename ?? d.clause ?? 'Not sectioned'}
            {d.page ? `, p.${d.page}` : ''}
          </p>

          {canEdit ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <Label>Status</Label>
                <Select value={d.status} onChange={(e) => patchDoc(d.id, { status: e.target.value })}>
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Owner</Label>
                <Input
                  defaultValue={d.owner ?? ''}
                  onBlur={(e) => e.target.value !== (d.owner ?? '') && patchDoc(d.id, { owner: e.target.value || null })}
                />
              </div>
              <div>
                <Label>Due date</Label>
                <Input
                  type="date"
                  defaultValue={d.dueDate ? d.dueDate.slice(0, 10) : ''}
                  onBlur={(e) => patchDoc(d.id, { dueDate: e.target.value || null })}
                />
              </div>
              <div>
                <Label>Company file mapping</Label>
                <Select
                  value={d.mappedCompanyFileId ?? ''}
                  onChange={(e) => patchDoc(d.id, { mappedCompanyFileId: e.target.value || null })}
                >
                  <option value="">— none —</option>
                  {libraryDocs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} ({l.docType})
                    </option>
                  ))}
                </Select>
              </div>
              {d.mappedCompanyFileId && (
                <div className="md:col-span-4 flex items-center gap-3">
                  {d.mappingConfirmed ? (
                    <Badge tone="pass">Mapping confirmed — matches this tender's requirement</Badge>
                  ) : (
                    <>
                      <Badge tone="conditional">Mapping not yet confirmed against this tender's specific requirement</Badge>
                      <Button size="sm" variant="secondary" onClick={() => patchDoc(d.id, { mappingConfirmed: true })}>
                        Confirm mapping
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            d.mappedCompanyFileLabel && <p className="text-xs text-ink-soft">Mapped: {d.mappedCompanyFileLabel}</p>
          )}
        </Card>
      ))}
    </div>
  );
}
