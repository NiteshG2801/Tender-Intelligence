'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import type { ConflictEvidence } from '@/lib/engine/types';

export interface FieldRow {
  id: string;
  fieldKey: string;
  fieldLabel: string;
  value: string | null;
  status: string;
  sourceFileId: string | null;
  sourceFilename: string | null;
  page: number | null;
  clause: string | null;
  line: number | null;
  conflicts?: ConflictEvidence[] | null;
  supersedesValue: string | null;
}

const STATUS_TONE: Record<string, 'pass' | 'conditional' | 'unknown' | 'clarification'> = {
  CONFIRMED: 'pass',
  NEEDS_REVIEW: 'conditional',
  NOT_MENTIONED: 'unknown',
  CLARIFICATION_REQUIRED: 'clarification'
};

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="grid grid-cols-[100px_1fr] gap-2 text-xs">
      <span className="text-ink-faint uppercase tracking-wide">{label}</span>
      <span className="text-ink-soft">{value}</span>
    </div>
  );
}

function ConflictCard({ conflict, tenderId }: { conflict: ConflictEvidence; tenderId: string }) {
  return (
    <div className="rounded-xl2 bg-base-dark/40 p-3 space-y-1">
      <p className="text-sm text-ink font-medium">{conflict.value}</p>
      <DetailRow
        label="Document"
        value={
          conflict.sourceFileId ? (
            <Link href={`/tenders/${tenderId}/files/${conflict.sourceFileId}/view`} className="text-accent-600 hover:underline">
              {conflict.filename}
            </Link>
          ) : (
            conflict.filename
          )
        }
      />
      <DetailRow label="Page" value={conflict.page ?? undefined} />
      <DetailRow label="Clause" value={conflict.clause ?? undefined} />
      <DetailRow label="Line" value={conflict.line ?? undefined} />
    </div>
  );
}

function FieldRowCard({ field, tenderId, canEdit }: { field: FieldRow; tenderId: string; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(field.value ?? '');
  const [current, setCurrent] = useState(field);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/fields/${current.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value, status: 'CONFIRMED' })
      });
      const data = await res.json();
      if (res.ok) {
        setCurrent({ ...current, id: data.field.id, value: data.field.value, status: data.field.status, conflicts: null, supersedesValue: current.value });
        setEditing(false);
      } else {
        alert(data.error ?? 'Failed to save.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirm() {
    setSaving(true);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/fields/${current.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CONFIRMED' })
      });
      const data = await res.json();
      if (res.ok) setCurrent({ ...current, status: data.field.status });
    } finally {
      setSaving(false);
    }
  }

  const isNotMentioned = current.status === 'NOT_MENTIONED';
  const isConflict = current.status === 'CLARIFICATION_REQUIRED';
  const hasStructuredConflicts = isConflict && current.conflicts && current.conflicts.length > 0;

  return (
    <Card padding="md">
      <div className="flex items-start justify-between gap-4 mb-2">
        <p className="text-sm font-semibold text-ink">{current.fieldLabel}</p>
        <Badge tone={STATUS_TONE[current.status] ?? 'unknown'}>{current.status.replace(/_/g, ' ')}</Badge>
      </div>

      {editing ? (
        <div className="flex gap-2 items-center mb-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} className="flex-1" />
          <Button size="sm" variant="primary" onClick={save} disabled={saving}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      ) : hasStructuredConflicts ? (
        <div className="space-y-2 mb-2">
          <p className="text-xs font-semibold text-status-clarification-fg uppercase tracking-wide">Conflict detected — {current.conflicts!.length} differing values found</p>
          {current.conflicts!.map((c, i) => (
            <ConflictCard key={i} conflict={c} tenderId={tenderId} />
          ))}
        </div>
      ) : (
        <div className="space-y-1.5 mb-2">
          <DetailRow
            label="Value"
            value={
              isNotMentioned ? <span className="italic text-ink-faint">Not mentioned in document</span> : <span className="text-ink">{current.value}</span>
            }
          />
          <DetailRow
            label="Source"
            value={
              current.sourceFileId ? (
                <Link href={`/tenders/${tenderId}/files/${current.sourceFileId}/view`} className="text-accent-600 hover:underline">
                  {current.sourceFilename}
                </Link>
              ) : (
                current.sourceFilename
              )
            }
          />
          <DetailRow label="Page" value={current.page ?? undefined} />
          <DetailRow label="Clause / Section" value={current.clause ?? undefined} />
          <DetailRow label="Line" value={current.line ?? undefined} />
        </div>
      )}

      {current.supersedesValue && (
        <p className="text-xs text-ink-faint mt-1">Supersedes earlier value: "{current.supersedesValue}"</p>
      )}

      {canEdit && !editing && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            {isNotMentioned ? 'Enter value' : hasStructuredConflicts ? 'Resolve conflict — enter correct value' : 'Correct value'}
          </Button>
          {current.status !== 'CONFIRMED' && !isNotMentioned && !hasStructuredConflicts && (
            <Button size="sm" variant="ghost" onClick={confirm} disabled={saving}>
              Confirm as-is
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function ExtractedFieldsView({ tenderId, fields, canEdit }: { tenderId: string; fields: FieldRow[]; canEdit: boolean }) {
  if (fields.length === 0) {
    return (
      <Card padding="lg" className="text-center text-ink-soft">
        No fields extracted yet. Upload tender documents and run analysis from the Upload page.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {fields.map((f) => (
        <FieldRowCard key={f.id} field={f} tenderId={tenderId} canEdit={canEdit} />
      ))}
    </div>
  );
}
