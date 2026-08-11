'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

interface Blank {
  index: number;
  label: string;
}

interface FilledFormRow {
  id: string;
  filename: string;
  createdAt: string;
  createdByName: string | null;
}

export function FormFillClient({ tenderId, fileId, filename }: { tenderId: string; fileId: string; filename: string }) {
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<'docx' | 'pdf' | 'unsupported' | null>(null);
  const [blanks, setBlanks] = useState<Blank[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [filledForms, setFilledForms] = useState<FilledFormRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/tenders/${tenderId}/files/${fileId}/fill`)
      .then((res) => res.json())
      .then((data) => {
        setKind(data.kind);
        setBlanks(data.blanks ?? []);
        setFilledForms(data.filledForms ?? []);
      })
      .finally(() => setLoading(false));
  }, [tenderId, fileId]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const valuesArray = blanks.map((b) => values[b.index] ?? null);
      const res = await fetch(`/api/tenders/${tenderId}/files/${fileId}/fill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: valuesArray })
      });
      const data = await res.json();
      if (res.ok) {
        setFilledForms((prev) => [{ ...data.filledForm, createdByName: null }, ...prev]);
      } else {
        setError(data.error ?? 'Failed to generate the filled copy.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Card padding="lg" className="text-center text-ink-soft">
        Scanning "{filename}" for fillable fields…
      </Card>
    );
  }

  if (kind === 'unsupported') {
    return (
      <Card padding="lg" className="text-center text-ink-soft">
        Form fill-in is only available for .docx and .pdf files. "{filename}" isn't one of those.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card padding="md" className="text-xs text-ink-faint">
        Detected blank fields in "{filename}" — filling in a value here generates a new copy with only that blank
        replaced. The original document's wording, structure and formatting are never altered; the original file is
        never modified.
      </Card>

      {blanks.length === 0 ? (
        <Card padding="lg" className="text-center text-ink-soft">
          No fillable blanks were detected in this document (no recognizable underscore-style blank lines or form
          fields). If this document does have fields to fill, this detector may not recognize how they're marked.
        </Card>
      ) : (
        <Card padding="md" className="space-y-3">
          {blanks.map((b) => (
            <div key={b.index}>
              <Label>{b.label}</Label>
              <Input
                value={values[b.index] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [b.index]: e.target.value }))}
                placeholder="Leave blank to keep the original underscores"
              />
            </div>
          ))}
          {error && <p className="text-sm text-status-fail-fg">{error}</p>}
          <div className="flex justify-end">
            <Button variant="primary" onClick={submit} disabled={submitting}>
              {submitting ? 'Generating…' : 'Generate filled copy'}
            </Button>
          </div>
        </Card>
      )}

      {filledForms.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide">Previously generated copies</p>
          {filledForms.map((f) => (
            <Card key={f.id} padding="sm" className="flex items-center justify-between">
              <div>
                <p className="text-sm text-ink">{f.filename}</p>
                <p className="text-xs text-ink-faint">
                  {new Date(f.createdAt).toLocaleString()}
                  {f.createdByName ? ` · ${f.createdByName}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone="pass">GENERATED</Badge>
                <a
                  href={`/api/tenders/${tenderId}/filled-forms/${f.id}/download`}
                  className="text-xs text-accent-600 hover:underline"
                >
                  Download
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
