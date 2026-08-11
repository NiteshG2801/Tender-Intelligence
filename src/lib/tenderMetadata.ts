import { db } from '@/lib/db';

const BACKFILL_MAP: { fieldKey: string; column: 'number' | 'authority' | 'issueDate' | 'estimatedValue' }[] = [
  { fieldKey: 'tenderNumber', column: 'number' },
  { fieldKey: 'procuringAuthority', column: 'authority' },
  { fieldKey: 'tenderIssueDate', column: 'issueDate' },
  { fieldKey: 'estimatedValue', column: 'estimatedValue' }
];

/**
 * Fills in Tender.number/authority/issueDate/estimatedValue from confirmed
 * extraction results once analysis has run, so the dashboard/tender header
 * don't sit blank just because the user was only asked for a title at
 * creation. Never overwrites a value that's already present -- whether it
 * got there from an earlier analysis or the user typed it in themselves.
 */
export async function backfillTenderMetadata(tenderId: string): Promise<void> {
  const tender = await db.tender.findUnique({ where: { id: tenderId } });
  if (!tender) return;

  const data: Record<string, string> = {};

  for (const { fieldKey, column } of BACKFILL_MAP) {
    if (tender[column]) continue;
    const field = await db.extractedField.findFirst({
      where: { tenderId, fieldKey, supersededById: null, status: 'CONFIRMED' }
    });
    if (field?.value) data[column] = field.value;
  }

  if (Object.keys(data).length > 0) {
    await db.tender.update({ where: { id: tenderId }, data });
  }
}
