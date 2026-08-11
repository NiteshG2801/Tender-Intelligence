'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function DeleteTenderButton({ tenderId, tenderTitle }: { tenderId: string; tenderTitle: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Delete "${tenderTitle}" and all its uploaded files, screening, checklist and document data? This can't be undone.`)) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/tenders/${tenderId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        router.refresh();
      } else {
        alert(data.error ?? 'Failed to delete tender.');
        setDeleting(false);
      }
    } catch {
      alert('Failed to delete tender.');
      setDeleting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={deleting}
      className="text-xs text-status-fail-fg hover:underline disabled:opacity-50"
    >
      {deleting ? 'Deleting…' : 'Delete'}
    </button>
  );
}
