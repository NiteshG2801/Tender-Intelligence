'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge, RiskBadge } from '@/components/ui/Badge';

interface RiskRow {
  id: string;
  description: string;
  clause: string | null;
  page: number | null;
  riskLevel: string;
  mitigation: string | null;
  owner: string | null;
}

interface ClarificationRow {
  id: string;
  questionText: string;
  clauseRef: string | null;
  status: string;
  answer: string | null;
}

const RISK_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const CLARIFICATION_STATUSES = ['DRAFT', 'SENT', 'ANSWERED'];

export function RisksClient({
  tenderId,
  risks: initialRisks,
  clarifications: initialClarifications,
  canEdit,
  canDelete
}: {
  tenderId: string;
  risks: RiskRow[];
  clarifications: ClarificationRow[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [risks, setRisks] = useState(initialRisks);
  const [clarifications, setClarifications] = useState(initialClarifications);
  const [newRisk, setNewRisk] = useState({ description: '', riskLevel: 'MEDIUM' });
  const [newQuestion, setNewQuestion] = useState({ questionText: '', clauseRef: '' });

  async function patchRisk(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/tenders/${tenderId}/risks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      setRisks((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? 'Failed to save.');
    }
  }

  async function deleteRisk(id: string) {
    if (!confirm('Remove this risk item?')) return;
    const res = await fetch(`/api/tenders/${tenderId}/risks/${id}`, { method: 'DELETE' });
    if (res.ok) setRisks((prev) => prev.filter((r) => r.id !== id));
  }

  async function addRisk() {
    if (!newRisk.description.trim()) return;
    const res = await fetch(`/api/tenders/${tenderId}/risks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRisk)
    });
    const data = await res.json();
    if (res.ok) {
      setRisks((prev) => [...prev, { ...data.risk }]);
      setNewRisk({ description: '', riskLevel: 'MEDIUM' });
    }
  }

  async function patchClarification(id: string, patch: Record<string, unknown>) {
    const res = await fetch(`/api/tenders/${tenderId}/clarifications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      setClarifications((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    } else {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? 'Failed to save.');
    }
  }

  async function addQuestion() {
    if (!newQuestion.questionText.trim()) return;
    const res = await fetch(`/api/tenders/${tenderId}/clarifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newQuestion)
    });
    const data = await res.json();
    if (res.ok) {
      setClarifications((prev) => [data.clarification, ...prev]);
      setNewQuestion({ questionText: '', clauseRef: '' });
    }
  }

  const levelCounts = RISK_LEVELS.map((l) => ({ level: l, count: risks.filter((r) => r.riskLevel === l).length }));

  return (
    <div className="max-w-5xl mx-auto px-6 space-y-10">
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-soft uppercase tracking-wide">Risk Register</h2>
          <div className="flex gap-2">
            {levelCounts.map(({ level, count }) => (
              <span key={level} className="text-xs text-ink-faint">
                {level}: {count}
              </span>
            ))}
          </div>
        </div>

        {risks.length === 0 && (
          <Card padding="lg" className="text-center text-ink-soft">
            No risks flagged yet. Run analysis on the Upload page, or add one manually below.
          </Card>
        )}

        {risks.map((r) => (
          <Card key={r.id} padding="md">
            <div className="flex items-start justify-between gap-4 mb-2">
              <p className="text-sm text-ink flex-1">{r.description}</p>
              <RiskBadge level={r.riskLevel} />
            </div>
            <p className="text-xs text-ink-faint mb-3">
              Source: {r.clause ?? 'Not sectioned'}
              {r.page ? `, p.${r.page}` : ''}
            </p>
            {canEdit ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <Label>Level</Label>
                  <Select value={r.riskLevel} onChange={(e) => patchRisk(r.id, { riskLevel: e.target.value })}>
                    {RISK_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Owner</Label>
                  <Input
                    defaultValue={r.owner ?? ''}
                    onBlur={(e) => e.target.value !== (r.owner ?? '') && patchRisk(r.id, { owner: e.target.value || null })}
                  />
                </div>
                <div className="md:col-span-2">
                  <Label>Mitigation</Label>
                  <Input
                    defaultValue={r.mitigation ?? ''}
                    placeholder="How this risk will be handled…"
                    onBlur={(e) => e.target.value !== (r.mitigation ?? '') && patchRisk(r.id, { mitigation: e.target.value || null })}
                  />
                </div>
                {canDelete && (
                  <div className="md:col-span-4 flex justify-end">
                    <Button variant="danger" size="sm" onClick={() => deleteRisk(r.id)}>
                      Remove
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              r.mitigation && <p className="text-xs text-ink-soft">Mitigation: {r.mitigation}</p>
            )}
          </Card>
        ))}

        {canEdit && (
          <Card padding="md" variant="pressed">
            <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide mb-3">Add a risk manually</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-3">
                <Input
                  placeholder="Describe the risk…"
                  value={newRisk.description}
                  onChange={(e) => setNewRisk((s) => ({ ...s, description: e.target.value }))}
                />
              </div>
              <div>
                <Select value={newRisk.riskLevel} onChange={(e) => setNewRisk((s) => ({ ...s, riskLevel: e.target.value }))}>
                  {RISK_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <Button variant="primary" size="sm" onClick={addRisk}>
                Add risk
              </Button>
            </div>
          </Card>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-ink-soft uppercase tracking-wide">Clarification Questions</h2>

        {clarifications.length === 0 && (
          <Card padding="lg" className="text-center text-ink-soft">
            No clarification questions drafted yet.
          </Card>
        )}

        {clarifications.map((c) => (
          <Card key={c.id} padding="md">
            <div className="flex items-start justify-between gap-4 mb-2">
              <p className="text-sm text-ink flex-1">{c.questionText}</p>
              <Badge tone={c.status === 'ANSWERED' ? 'pass' : c.status === 'SENT' ? 'conditional' : 'unknown'}>{c.status}</Badge>
            </div>
            {c.clauseRef && <p className="text-xs text-ink-faint mb-3">Ref: {c.clauseRef}</p>}
            {canEdit ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <Label>Status</Label>
                  <Select value={c.status} onChange={(e) => patchClarification(c.id, { status: e.target.value })}>
                    {CLARIFICATION_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Label>Answer (once received)</Label>
                  <Textarea
                    defaultValue={c.answer ?? ''}
                    rows={2}
                    onBlur={(e) => e.target.value !== (c.answer ?? '') && patchClarification(c.id, { answer: e.target.value || null })}
                  />
                </div>
              </div>
            ) : (
              c.answer && <p className="text-xs text-ink-soft">Answer: {c.answer}</p>
            )}
          </Card>
        ))}

        {canEdit && (
          <Card padding="md" variant="pressed">
            <p className="text-xs font-semibold text-ink-soft uppercase tracking-wide mb-3">Draft a new question</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-3">
                <Textarea
                  placeholder="What needs clarifying from the procuring authority?"
                  rows={2}
                  value={newQuestion.questionText}
                  onChange={(e) => setNewQuestion((s) => ({ ...s, questionText: e.target.value }))}
                />
              </div>
              <div>
                <Label>Clause reference</Label>
                <Input
                  placeholder="e.g. Clause 12.3"
                  value={newQuestion.clauseRef}
                  onChange={(e) => setNewQuestion((s) => ({ ...s, clauseRef: e.target.value }))}
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <Button variant="primary" size="sm" onClick={addQuestion}>
                Add question
              </Button>
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}
