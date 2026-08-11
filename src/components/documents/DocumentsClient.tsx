'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { InlineUploadForm } from '@/components/library/InlineUploadForm';

interface DocRow {
  id: string;
  name: string;
  formatSpec: string | null;
  mandatory: boolean;
  status: string;
  clause: string | null;
  page: number | null;
  line: number | null;
  sourceFileId: string | null;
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

// The tracker only ever shows HAVE / DO NOT HAVE (Phase 2, Feature 12A) --
// READY and SUBMITTED both read as "have it", everything else as "don't".
// The underlying 4-state DocumentStatus enum is left alone at the data layer
// (the Report/Excel export and audit log still use it) so this is purely a
// simplification of what this section's UI exposes.
function hasDocument(status: string): boolean {
  return status === 'READY' || status === 'SUBMITTED';
}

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
  const [libraryDocsList, setLibraryDocsList] = useState(libraryDocs);
  const [mandatoryFilter, setMandatoryFilter] = useState<'all' | 'mandatory' | 'desirable'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'have' | 'missing'>('all');
  const [addingEvidenceFor, setAddingEvidenceFor] = useState<string | null>(null);

  const mandatoryDocs = documents.filter((d) => d.mandatory);
  const doneCount = mandatoryDocs.filter((d) => hasDocument(d.status)).length;
  const progressPct = mandatoryDocs.length ? (doneCount / mandatoryDocs.length) * 100 : 0;

  const filtered = useMemo(
    () =>
      documents.filter((d) => {
        if (mandatoryFilter === 'mandatory' && !d.mandatory) return false;
        if (mandatoryFilter === 'desirable' && d.mandatory) return false;
        if (statusFilter === 'have' && !hasDocument(d.status)) return false;
        if (statusFilter === 'missing' && hasDocument(d.status)) return false;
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
                    ? libraryDocsList.find((l) => l.id === patch.mappedCompanyFileId)?.label ?? null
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
            {doneCount} / {mandatoryDocs.length} mandatory documents on hand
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
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
            <option value="all">All</option>
            <option value="have">Have</option>
            <option value="missing">Do not have</option>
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

      {filtered.map((d) => {
        const have = hasDocument(d.status);
        return (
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
                <Badge tone={have ? 'pass' : 'unknown'}>{have ? 'HAVE' : 'DO NOT HAVE'}</Badge>
              </div>
            </div>
            {d.formatSpec && <p className="text-xs text-ink-soft mb-1">Format: {d.formatSpec}</p>}
            <p className="text-xs text-ink-faint mb-4">
              Source: {d.sourceFilename ?? d.clause ?? 'Not sectioned'}
              {d.page ? `, p.${d.page}` : ''}
              {d.line ? `, line ${d.line}` : ''}
              {d.sourceFileId && (
                <>
                  {' '}
                  ·{' '}
                  <Link href={`/tenders/${tenderId}/files/${d.sourceFileId}/view`} className="text-accent-600 hover:underline">
                    View source
                  </Link>
                </>
              )}
            </p>

            {canEdit ? (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={have ? 'primary' : 'secondary'}
                    onClick={() => patchDoc(d.id, { status: 'READY' })}
                  >
                    Have it
                  </Button>
                  <Button
                    size="sm"
                    variant={!have ? 'primary' : 'secondary'}
                    onClick={() => patchDoc(d.id, { status: 'COMPANY_INPUT_REQUIRED' })}
                  >
                    Don't have it
                  </Button>
                </div>

                {have ? (
                  <div>
                    <Label>Company file mapping</Label>
                    <div className="flex gap-2">
                      <Select
                        className="flex-1"
                        value={d.mappedCompanyFileId ?? ''}
                        onChange={(e) => patchDoc(d.id, { mappedCompanyFileId: e.target.value || null })}
                      >
                        <option value="">— none —</option>
                        {libraryDocsList.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label} ({l.docType})
                          </option>
                        ))}
                      </Select>
                      {d.mappedCompanyFileId && (
                        <Link href={`/library/${d.mappedCompanyFileId}/view`}>
                          <Button size="sm" variant="secondary">
                            View
                          </Button>
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setAddingEvidenceFor(addingEvidenceFor === d.id ? null : d.id)}
                      >
                        Add document
                      </Button>
                    </div>
                    {addingEvidenceFor === d.id && (
                      <div className="mt-2">
                        <InlineUploadForm
                          onCancel={() => setAddingEvidenceFor(null)}
                          onUploaded={(doc) => {
                            setLibraryDocsList((prev) => [doc, ...prev]);
                            setAddingEvidenceFor(null);
                            patchDoc(d.id, { mappedCompanyFileId: doc.id });
                          }}
                        />
                      </div>
                    )}
                    {d.mappedCompanyFileId && (
                      <div className="flex items-center gap-3 mt-2">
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
                  <p className="text-xs text-status-fail-fg">Required document not yet available for this tender.</p>
                )}
              </div>
            ) : have ? (
              <div className="flex items-center gap-2">
                {d.mappedCompanyFileLabel && <p className="text-xs text-ink-soft">Mapped: {d.mappedCompanyFileLabel}</p>}
                {d.mappedCompanyFileId && (
                  <Link href={`/library/${d.mappedCompanyFileId}/view`} className="text-xs text-accent-600 hover:underline">
                    View
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-xs text-status-fail-fg">Required document not yet available for this tender.</p>
            )}
          </Card>
        );
      })}
    </div>
  );
}
