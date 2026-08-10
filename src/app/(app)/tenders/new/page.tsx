'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Input, Label } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function NewTenderPage() {
  const router = useRouter();
  const [form, setForm] = useState({ title: '', number: '', authority: '', issueDate: '', estimatedValue: '' });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/tenders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to create tender.');
        return;
      }
      router.push(`/tenders/${data.tender.id}/upload`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="max-w-xl mx-auto px-6 py-10">
      <h1 className="text-xl font-semibold text-ink mb-1">New Tender</h1>
      <p className="text-sm text-ink-soft mb-6">
        Record what you know now — anything left blank can be auto-detected from the documents you upload next.
      </p>
      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="title">Title *</Label>
            <Input id="title" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Construction of XYZ Canal Lining, Package 3" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="number">Tender number</Label>
              <Input id="number" value={form.number} onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="authority">Issuing authority</Label>
              <Input id="authority" value={form.authority} onChange={(e) => setForm((f) => ({ ...f, authority: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="issueDate">Issue date</Label>
              <Input id="issueDate" type="date" value={form.issueDate} onChange={(e) => setForm((f) => ({ ...f, issueDate: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="estimatedValue">Estimated value</Label>
              <Input id="estimatedValue" value={form.estimatedValue} onChange={(e) => setForm((f) => ({ ...f, estimatedValue: e.target.value }))} placeholder="As stated in tender" />
            </div>
          </div>
          {error && <p className="text-sm text-status-fail-fg">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create tender and continue to upload'}
          </Button>
        </form>
      </Card>
    </main>
  );
}
