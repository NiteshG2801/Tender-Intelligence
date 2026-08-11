'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { checkStandardVolumes } from '@/lib/parsing/volumeCheck';

interface SectionRow {
  sectionIndex: number;
  pageNumber: number | null;
  heading: string | null;
  text?: string | null;
  charCount: number;
  needsOcrReview: boolean;
  ocrApplied: boolean;
}

interface FileRow {
  id: string;
  filename: string;
  mimeType: string;
  isAddendum: boolean;
  addendumSeq: number | null;
  parseStatus: string;
  parseError: string | null;
  sections: SectionRow[];
}

const PARSE_STATUS_TONE: Record<string, 'pass' | 'conditional' | 'fail' | 'unknown'> = {
  PARSED: 'pass',
  PARSING: 'conditional',
  PENDING: 'unknown',
  FAILED: 'fail'
};

const FILLABLE_MIME_TYPES = new Set(['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/pdf']);

export function UploadClient({
  tenderId,
  initialFiles,
  canEdit
}: {
  tenderId: string;
  initialFiles: FileRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [files, setFiles] = useState(initialFiles);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisSummary, setAnalysisSummary] = useState<Record<string, number> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const volumeStatus = useMemo(() => checkStandardVolumes(files), [files]);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function refetchFiles() {
    const res = await fetch(`/api/tenders/${tenderId}/files`);
    if (res.ok) {
      const data = await res.json();
      setFiles(data.files);
    }
  }

  async function deleteFile(file: FileRow) {
    if (!window.confirm(`Remove "${file.filename}" from this tender? This can't be undone from here.`)) return;
    setDeletingId(file.id);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/files/${file.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setFiles((prev) => prev.filter((f) => f.id !== file.id));
        router.refresh();
      } else {
        alert(data.error ?? 'Failed to remove file.');
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function uploadFiles(fileList: FileList | File[]) {
    const list = Array.from(fileList);
    if (list.length === 0) return;
    setUploading(true);
    setUploadWarnings([]);
    try {
      const formData = new FormData();
      for (const f of list) formData.append('files', f);
      const res = await fetch(`/api/tenders/${tenderId}/files`, { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok) {
        const warnings = (data.results as { filename: string; status: string; warnings: string[] }[])
          .flatMap((r) => r.warnings.map((w) => `${r.filename}: ${w}`));
        setUploadWarnings(warnings);
        await refetchFiles();
        router.refresh();
      } else {
        alert(data.error ?? 'Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  }

  async function runAnalysis() {
    setAnalyzing(true);
    setAnalysisSummary(null);
    try {
      const res = await fetch(`/api/tenders/${tenderId}/analyze`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setAnalysisSummary(data.summary);
        router.refresh();
      } else {
        alert(data.error ?? 'Analysis failed.');
      }
    } finally {
      setAnalyzing(false);
    }
  }

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <p className="text-xs text-ink-faint">Upload &amp; Document Map — Phase 1</p>

      {canEdit ? (
        <Card
          padding="lg"
          variant={dragOver ? 'pressed' : 'raised'}
          className="text-center cursor-pointer border-2 border-dashed border-transparent"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".zip,.pdf,.docx,.xlsx,.xlsm"
            className="hidden"
            onChange={(e) => e.target.files && uploadFiles(e.target.files)}
          />
          <p className="text-sm text-ink-soft">
            {uploading ? 'Uploading and parsing…' : 'Drag & drop tender files here, or click to browse'}
          </p>
          <p className="text-xs text-ink-faint mt-1">
            ZIP, PDF, DOCX, XLSX, XLSM (incl. BOQ workbooks) — single files, volumes, or addenda (legacy binary
            .doc/.xls aren't supported; save as .docx/.xlsx first)
          </p>
        </Card>
      ) : (
        <Card padding="lg" className="text-center text-ink-soft">
          Viewers cannot upload files. Contact a reviewer or bid manager to add documents.
        </Card>
      )}

      {uploadWarnings.length > 0 && (
        <Card padding="md" className="border-l-4 border-status-conditional-fg">
          <p className="text-xs font-semibold text-ink-soft mb-2">Parsing notes</p>
          <ul className="text-xs text-ink-soft list-disc list-inside space-y-1">
            {uploadWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Card>
      )}

      {files.length > 0 && (
        <Card padding="md">
          <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide mb-3">Standard tender volumes</p>
          <div className="space-y-2">
            {volumeStatus.map((v) => (
              <div key={v.label} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-ink-soft">{v.label}</span>
                {v.detected ? (
                  <span className="flex items-center gap-2">
                    <Badge tone="pass">DETECTED</Badge>
                    {v.evidence && (
                      <span className="text-ink-faint">
                        {v.evidence.filename}
                        {v.evidence.pageNumber ? `, p.${v.evidence.pageNumber}` : ''}
                        {v.evidence.heading ? ` — ${v.evidence.heading}` : ''}
                      </span>
                    )}
                  </span>
                ) : (
                  <Badge tone="unknown">NOT DETECTED</Badge>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-faint mt-3">
            Based on filenames and extracted text — upload the corresponding volume if this tender includes one and
            it isn't showing as detected, or disregard if genuinely not applicable to this tender.
          </p>
        </Card>
      )}

      <div className="space-y-3">
        <p className="text-sm font-semibold text-ink-soft uppercase tracking-wide text-xs">File inventory</p>
        {files.length === 0 && <Card padding="lg" className="text-center text-ink-soft">No files uploaded yet.</Card>}
        {files.map((f) => (
          <Card key={f.id} padding="md">
            <div className="flex items-center justify-between gap-3 cursor-pointer" onClick={() => toggleExpand(f.id)}>
              <div>
                <p className="text-sm text-ink font-medium">{f.filename}</p>
                <p className="text-xs text-ink-faint">
                  {f.sections.length} section(s)
                  {f.isAddendum ? ` · Addendum${f.addendumSeq ? ` #${f.addendumSeq}` : ''}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Badge tone={PARSE_STATUS_TONE[f.parseStatus] ?? 'unknown'}>{f.parseStatus}</Badge>
                <Link
                  href={`/tenders/${tenderId}/files/${f.id}/view`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs text-accent-600 hover:underline"
                >
                  View
                </Link>
                <a
                  href={`/api/tenders/${tenderId}/files/${f.id}/download`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs text-accent-600 hover:underline"
                >
                  Download
                </a>
                {canEdit && FILLABLE_MIME_TYPES.has(f.mimeType) && (
                  <Link
                    href={`/tenders/${tenderId}/files/${f.id}/fill`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-xs text-accent-600 hover:underline"
                  >
                    Fill in
                  </Link>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFile(f);
                    }}
                    disabled={deletingId === f.id}
                    className="text-xs text-status-fail-fg hover:underline disabled:opacity-50"
                  >
                    {deletingId === f.id ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </div>
            </div>
            {f.parseError && <p className="text-xs text-status-fail-fg mt-2">{f.parseError}</p>}
            {expanded.has(f.id) && (
              <div className="mt-3 pt-3 border-t border-black/5 space-y-1 max-h-64 overflow-y-auto">
                {f.sections.map((s) => (
                  <div key={s.sectionIndex} className="flex items-center justify-between text-xs text-ink-soft">
                    <span>
                      {s.pageNumber ? `Page ${s.pageNumber}` : `Section ${s.sectionIndex + 1}`}
                      {s.heading ? ` — ${s.heading}` : ''}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-ink-faint">{s.charCount} chars</span>
                      {s.needsOcrReview && <Badge tone="conditional">OCR REVIEW</Badge>}
                      {s.ocrApplied && <Badge tone="pass">OCR APPLIED</Badge>}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      {canEdit && (
        <Card padding="md" className="flex items-center justify-between">
          <div>
            <p className="text-sm text-ink font-medium">Run analysis</p>
            <p className="text-xs text-ink-soft">
              Extracts screening fields, detects eligibility criteria, risks and submission documents from everything
              parsed above.
            </p>
          </div>
          <Button variant="primary" onClick={runAnalysis} disabled={analyzing || files.length === 0}>
            {analyzing ? 'Analyzing…' : 'Run analysis'}
          </Button>
        </Card>
      )}

      {analysisSummary && (
        <Card padding="md">
          <p className="text-xs font-semibold text-ink-soft mb-2">Analysis complete</p>
          <ul className="text-xs text-ink-soft grid grid-cols-2 md:grid-cols-3 gap-1">
            <li>Sections scanned: {analysisSummary.chunksScanned}</li>
            <li>Fields evaluated: {analysisSummary.fieldsEvaluated}</li>
            <li>New criteria: {analysisSummary.newCriteria}</li>
            <li>New documents: {analysisSummary.newDocuments}</li>
          </ul>
        </Card>
      )}
    </div>
  );
}
