'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

interface DocRow {
  id: string;
  docType: string;
  label: string;
  filename: string;
  issueDate: string | null;
  expiryDate: string | null;
}

function expiryTone(expiryDate: string | null): 'pass' | 'conditional' | 'fail' | 'neutral' {
  if (!expiryDate) return 'neutral';
  const days = (new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (days < 0) return 'fail';
  if (days < 60) return 'conditional';
  return 'pass';
}

export function LibraryClient({ documents: initialDocs, canEdit, canDelete }: { documents: DocRow[]; canEdit: boolean; canDelete: boolean }) {
  const [documents, setDocuments] = useState(initialDocs);
  const [docType, setDocType] = useState('');
  const [label, setLabel] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file || !docType.trim() || !label.trim()) {
      alert('File, document type and label are required.');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('docType', docType);
      formData.append('label', label);
      if (issueDate) formData.append('issueDate', issueDate);
      if (expiryDate) formData.append('expiryDate', expiryDate);

      const res = await fetch('/api/library', { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok) {
        setDocuments((prev) => [
          {
            id: data.document.id,
            docType: data.document.docType,
            label: data.document.label,
            filename: data.document.filename,
            issueDate: data.document.issueDate,
            expiryDate: data.document.expiryDate
          },
          ...prev
        ]);
        setDocType('');
        setLabel('');
        setIssueDate('');
        setExpiryDate('');
        if (fileRef.current) fileRef.current.value = '';
      } else {
        alert(data.error ?? 'Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Remove this document from the library?')) return;
    const res = await fetch(`/api/library/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } else {
      alert(data.error ?? 'Failed to delete.');
    }
  }

  return (
    <main className="max-w-4xl mx-auto px-6 py-10 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Company Document Library</h1>
        <p className="text-sm text-ink-soft">
          Reusable evidence (registrations, financials, certificates) that can be mapped against requirements across
          multiple tenders. Mapping a stored document to a new tender still requires explicit confirmation there.
        </p>
      </div>

      {canEdit && (
        <Card padding="md" variant="pressed">
          <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide mb-3">Add a document</p>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <Label>Document type</Label>
              <Input value={docType} onChange={(e) => setDocType(e.target.value)} placeholder="e.g. ISO Certificate" />
            </div>
            <div>
              <Label>Label</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. ISO 9001:2015" />
            </div>
            <div>
              <Label>Issue date</Label>
              <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div>
              <Label>Expiry date</Label>
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </div>
            <div>
              <Label>File</Label>
              <input ref={fileRef} type="file" className="text-xs" />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="primary" size="sm" onClick={upload} disabled={uploading}>
              {uploading ? 'Uploading…' : 'Upload'}
            </Button>
          </div>
        </Card>
      )}

      {documents.length === 0 && (
        <Card padding="lg" className="text-center text-ink-soft">
          No company documents on file yet.
        </Card>
      )}

      {documents.map((d) => (
        <Card key={d.id} padding="md">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-ink">{d.label}</p>
              <p className="text-xs text-ink-soft">
                {d.docType} — {d.filename}
              </p>
              <p className="text-xs text-ink-faint mt-1">
                {d.issueDate ? `Issued ${d.issueDate.slice(0, 10)}` : 'No issue date on file'}
                {d.expiryDate ? ` · Expires ${d.expiryDate.slice(0, 10)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {d.expiryDate && <Badge tone={expiryTone(d.expiryDate)}>{expiryTone(d.expiryDate) === 'fail' ? 'EXPIRED' : expiryTone(d.expiryDate) === 'conditional' ? 'EXPIRING SOON' : 'VALID'}</Badge>}
              <Link href={`/library/${d.id}/view`} className="text-xs text-accent-600 hover:underline">
                View
              </Link>
              <a href={`/api/library/${d.id}/download`} className="text-xs text-accent-600 hover:underline">
                Download
              </a>
              {canDelete && (
                <Button variant="danger" size="sm" onClick={() => remove(d.id)}>
                  Remove
                </Button>
              )}
            </div>
          </div>
        </Card>
      ))}
    </main>
  );
}
