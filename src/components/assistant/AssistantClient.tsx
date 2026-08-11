'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

interface SourceCitation {
  kind: 'internal_document' | 'company_library' | 'tender_field';
  label: string;
  documentName?: string;
  sourceFileId?: string | null;
  page?: number | null;
  clause?: string | null;
  line?: number | null;
  excerpt?: string;
  libraryDocId?: string;
}

interface AnswerEntry {
  question: string;
  answer: string;
  sources: SourceCitation[];
  usedLLM: boolean;
  llmUnavailable?: boolean;
  error?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Who is the issuing authority?',
  'What is the submission deadline?',
  'What is the EMD?',
  'What is the minimum turnover requirement?',
  'What is the JV requirement?'
];

function SourceBadge({ source }: { source: SourceCitation }) {
  if (source.kind === 'company_library') {
    return <Badge tone="neutral">COMPANY LIBRARY</Badge>;
  }
  return <Badge tone="pass">INTERNAL TENDER DOCUMENT</Badge>;
}

function SourceRow({ source, tenderId }: { source: SourceCitation; tenderId: string }) {
  return (
    <div className="rounded-xl2 bg-base-dark/40 p-3 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-ink font-medium">{source.label}</p>
        <SourceBadge source={source} />
      </div>
      {source.kind === 'company_library' && source.libraryDocId && (
        <Link href={`/library/${source.libraryDocId}/view`} className="text-xs text-accent-600 hover:underline">
          View document
        </Link>
      )}
      {source.kind !== 'company_library' && (
        <p className="text-xs text-ink-faint">
          {source.page ? `Page ${source.page}` : ''}
          {source.clause ? `${source.page ? ' · ' : ''}${source.clause}` : ''}
          {source.line ? ` · Line ${source.line}` : ''}
          {source.sourceFileId && (
            <>
              {' '}
              ·{' '}
              <Link href={`/tenders/${tenderId}/files/${source.sourceFileId}/view`} className="text-accent-600 hover:underline">
                View source
              </Link>
            </>
          )}
        </p>
      )}
      {source.excerpt && <p className="text-xs text-ink-soft italic mt-1">"{source.excerpt}"</p>}
    </div>
  );
}

export function AssistantClient({ tenderId }: { tenderId: string }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<AnswerEntry[]>([]);
  const [asking, setAsking] = useState(false);

  async function ask(q: string) {
    const trimmed = q.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setQuestion('');
    try {
      const res = await fetch(`/api/tenders/${tenderId}/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed })
      });
      const data = await res.json();
      if (res.ok) {
        setHistory((prev) => [...prev, { question: trimmed, answer: data.answer, sources: data.sources ?? [], usedLLM: data.usedLLM, llmUnavailable: data.llmUnavailable }]);
      } else {
        setHistory((prev) => [...prev, { question: trimmed, answer: data.error ?? 'Something went wrong.', sources: [], usedLLM: false, error: true }]);
      }
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card padding="md" className="text-xs text-ink-faint">
        Answers only from this tender's uploaded documents and your Company Library, with citations — nothing is
        invented, and if it's not found, the assistant says so. Public web lookup isn't enabled yet.
      </Card>

      {history.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <Button key={q} size="sm" variant="secondary" onClick={() => ask(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {history.map((entry, i) => (
          <div key={i} className="space-y-2">
            <p className="text-sm font-semibold text-ink">{entry.question}</p>
            <Card padding="md" className={entry.error ? 'border-l-4 border-status-fail-fg' : undefined}>
              <p className="text-sm text-ink whitespace-pre-wrap">{entry.answer}</p>
              {entry.llmUnavailable && (
                <p className="text-xs text-status-conditional-fg mt-2">AI summarization unavailable — showing raw matches instead.</p>
              )}
              {entry.sources.length > 0 && (
                <div className="mt-3 space-y-2">
                  {entry.sources.map((s, j) => (
                    <SourceRow key={j} source={s} tenderId={tenderId} />
                  ))}
                </div>
              )}
            </Card>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this tender…"
          className="flex-1"
          disabled={asking}
        />
        <Button type="submit" variant="primary" disabled={asking || !question.trim()}>
          {asking ? 'Thinking…' : 'Ask'}
        </Button>
      </form>
    </div>
  );
}
