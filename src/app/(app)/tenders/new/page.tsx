'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Input, Label } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function NewTenderPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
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
        body: JSON.stringify({ title })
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
        Give it a name you'll recognize — tender number, issuing authority, issue date, submission deadline and
        estimated value are all detected automatically from the documents you upload next, each with a source
        citation. Anything genuinely not stated in the documents is marked "Not mentioned in document" rather than
        guessed.
      </p>
      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="title">Tender name *</Label>
            <Input
              id="title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Construction of XYZ Canal Lining, Package 3"
              autoFocus
            />
          </div>
          {error && <p className="text-sm text-status-fail-fg">{error}</p>}
          <Button type="submit" variant="primary" className="w-full" disabled={submitting || !title.trim()}>
            {submitting ? 'Creating…' : 'Create tender and continue to upload'}
          </Button>
        </form>
      </Card>
    </main>
  );
}
