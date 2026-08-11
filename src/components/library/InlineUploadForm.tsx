'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';

export interface UploadedLibraryDoc {
  id: string;
  label: string;
  docType: string;
}

/**
 * Compact "add a new company document" form embedded directly in an evidence
 * picker (Checklist criterion, Documents mapping) instead of requiring a
 * detour to the Company Library page first. Reuses the same POST /api/library
 * upload endpoint the Library page itself uses.
 */
export function InlineUploadForm({ onUploaded, onCancel }: { onUploaded: (doc: UploadedLibraryDoc) => void; onCancel: () => void }) {
  const [docType, setDocType] = useState('');
  const [label, setLabel] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
      const res = await fetch('/api/library', { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok) {
        onUploaded({ id: data.document.id, label: data.document.label, docType: data.document.docType });
      } else {
        alert(data.error ?? 'Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-xl2 bg-base-dark/40 p-3 space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div>
          <Label>Document type</Label>
          <Input value={docType} onChange={(e) => setDocType(e.target.value)} placeholder="e.g. ISO Certificate" />
        </div>
        <div>
          <Label>Label</Label>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. ISO 9001:2015" />
        </div>
        <div>
          <Label>File</Label>
          <input ref={fileRef} type="file" className="text-xs" />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" onClick={upload} disabled={uploading}>
          {uploading ? 'Uploading…' : 'Upload & attach'}
        </Button>
      </div>
    </div>
  );
}
