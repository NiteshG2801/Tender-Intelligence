import { db } from '@/lib/db';
import { normalizeValue } from './textUtils';
import type { CriterionResult, DocumentResult, FieldExtractionResult, RiskResult } from './types';

/**
 * All persist* functions are safe to call repeatedly (e.g. after a new
 * addendum is uploaded and the tender is re-analyzed). Extracted fields keep
 * a full supersession chain (Mandatory Analysis Rule 9). Criteria/risks/
 * documents carry user-entered evidence, status, owners, etc. once created,
 * so re-analysis only adds newly-detected rows and never touches or deletes
 * an existing one — that would destroy real user work.
 */

export async function persistExtractedFields(tenderId: string, results: FieldExtractionResult[]): Promise<void> {
  const current = await db.extractedField.findMany({
    where: { tenderId, supersededById: null },
    orderBy: { createdAt: 'asc' }
  });
  const currentByKey = new Map(current.map((c) => [c.fieldKey, c]));

  for (const r of results) {
    const existing = currentByKey.get(r.fieldKey);

    if (!existing) {
      await db.extractedField.create({
        data: {
          tenderId,
          fieldKey: r.fieldKey,
          fieldLabel: r.fieldLabel,
          value: r.value,
          sourceFileId: r.sourceFileId,
          page: r.page,
          clause: r.clause,
          status: r.status
        }
      });
      continue;
    }

    // A manual correction is a deliberate human override (see the fields
    // PATCH route) -- re-analysis must never silently supersede it back to
    // the engine's original value. The user can re-correct or confirm the
    // field explicitly if a newer engine-extracted value should replace it.
    if (existing.clause?.startsWith('Manually entered')) continue;

    const unchanged = normalizeValue(existing.value ?? '') === normalizeValue(r.value ?? '') && existing.status === r.status;
    if (unchanged) continue;

    const created = await db.extractedField.create({
      data: {
        tenderId,
        fieldKey: r.fieldKey,
        fieldLabel: r.fieldLabel,
        value: r.value,
        sourceFileId: r.sourceFileId,
        page: r.page,
        clause: r.clause,
        status: r.status
      }
    });
    await db.extractedField.update({ where: { id: existing.id }, data: { supersededById: created.id } });
  }
}

export async function persistCriteria(tenderId: string, results: CriterionResult[]): Promise<number> {
  const existing = await db.eligibilityCriterion.findMany({ where: { tenderId } });
  const existingKeys = new Set(existing.map((e) => `${e.category}::${normalizeValue(e.requirementText)}`));

  let created = 0;
  for (const r of results) {
    const key = `${r.category}::${normalizeValue(r.requirementText)}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    await db.eligibilityCriterion.create({
      data: {
        tenderId,
        category: r.category,
        requirementText: r.requirementText,
        sourceFileId: r.sourceFileId,
        page: r.page,
        clause: r.clause,
        mandatory: r.mandatory,
        status: 'UNKNOWN'
      }
    });
    created++;
  }
  return created;
}

export async function persistRisks(tenderId: string, results: RiskResult[]): Promise<number> {
  const existing = await db.riskItem.findMany({ where: { tenderId } });
  const existingKeys = new Set(existing.map((e) => normalizeValue(e.description)));

  let created = 0;
  for (const r of results) {
    const key = normalizeValue(r.description);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    await db.riskItem.create({
      data: {
        tenderId,
        description: r.description,
        sourceFileId: r.sourceFileId,
        page: r.page,
        clause: r.clause,
        riskLevel: r.riskLevel
      }
    });
    created++;
  }
  return created;
}

export async function persistDocuments(tenderId: string, results: DocumentResult[]): Promise<number> {
  const existing = await db.submissionDocument.findMany({ where: { tenderId } });
  const existingKeys = new Set(existing.map((e) => normalizeValue(e.name)));

  let created = 0;
  for (const r of results) {
    const key = normalizeValue(r.name);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    await db.submissionDocument.create({
      data: {
        tenderId,
        name: r.name,
        formatSpec: r.formatSpec,
        mandatory: r.mandatory,
        sourceFileId: r.sourceFileId,
        page: r.page,
        clause: r.clause,
        status: 'COMPANY_INPUT_REQUIRED'
      }
    });
    created++;
  }
  return created;
}
