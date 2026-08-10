'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

export interface FieldRow {
  id: string;
  fieldKey: string;
  fieldLabel: string;
  value: string | null;
  status: string;
  sourceFilename: string | null;
  page: number | null;
  clause: string | null;
  supersedesValue: string | null;
}

const STATUS_TONE: Record<string, 'pass' | 'conditional' | 'unknown' | 'clarification'> = {
  CONFIRMED: 'pass',
  NEEDS_REVIEW: 'conditional',
  NOT_MENTIONED: 'unknown',
  CLARIFICATION_REQUIRED: 'clarification'
};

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
        setCurrent({ ...current, id: data.field.id, value: data.field.value, status: data.field.status, supersedesValue: current.value });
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

  return (
    <Card padding="md">
      <div className="flex items-start justify-between gap-4 mb-1">
        <p className="text-sm font-semibold text-ink">{current.fieldLabel}</p>
        <Badge tone={STATUS_TONE[current.status] ?? 'unknown'}>{current.status.replace(/_/g, ' ')}</Badge>
      </div>

      {!editing ? (
        <p className={isNotMentioned ? 'text-sm italic text-ink-faint' : isConflict ? 'text-sm text-status-clarification-fg' : 'text-sm text-ink'}>
          {isNotMentioned ? 'Not mentioned in document' : current.value}
        </p>
      ) : (
        <div className="flex gap-2 items-center">
          <Input value={value} onChange={(e) => setValue(e.target.value)} className="flex-1" />
          <Button size="sm" variant="primary" onClick={save} disabled={saving}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      )}

      <p className="text-xs text-ink-faint mt-2">
        {current.sourceFilename ? (
          <>
            Source: {current.sourceFilename}
            {current.page ? `, p.${current.page}` : ''}
            {current.clause ? ` — ${current.clause}` : ''}
          </>
        ) : (
          current.clause ?? 'No citation available'
        )}
      </p>

      {current.supersedesValue && (
        <p className="text-xs text-ink-faint mt-1">Supersedes earlier value: “{current.supersedesValue}”</p>
      )}

      {canEdit && !editing && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            {isNotMentioned ? 'Enter value' : 'Correct value'}
          </Button>
          {current.status !== 'CONFIRMED' && !isNotMentioned && (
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
