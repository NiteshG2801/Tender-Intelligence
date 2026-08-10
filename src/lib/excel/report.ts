import ExcelJS from 'exceljs';
import { db } from '@/lib/db';
import { computeEligibilityVerdict } from '@/lib/verdict';
import { FIELD_PATTERNS } from '@/lib/engine/fieldPatterns';

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3A4250' } };
const HEADER_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FFFFFFFF' }, bold: true };

const RISK_FILL: Record<string, string> = {
  CRITICAL: 'FFF8D7DA',
  HIGH: 'FFFCE4CC',
  MEDIUM: 'FFFDF3CD',
  LOW: 'FFE2F0E5'
};

const CRITERION_FILL: Record<string, string> = {
  PASS: 'FFDBF2E3',
  CONDITIONAL_PASS: 'FFFCEFD1',
  FAIL: 'FFFBE1E1',
  UNKNOWN: 'FFE7E9EC',
  CLARIFICATION_REQUIRED: 'FFE4E7FB'
};

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  row.height = 22;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function fillCell(cell: ExcelJS.Cell, argb: string | undefined) {
  if (!argb) return;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

const RECOMMENDATION_TEXT: Record<string, string> = {
  ELIGIBLE:
    'PROCEED WITH BID PREPARATION — every mandatory eligibility criterion currently has verified evidence attached. This reflects checklist status only; it is not a submission clearance (see the Document Index sheet for outstanding submission items).',
  NOT_ELIGIBLE:
    'DO NOT PROCEED WITHOUT RESOLVING FAILED CRITERIA — at least one mandatory eligibility criterion is marked FAIL. Review the reasons below before committing further bid preparation effort.',
  INCOMPLETE:
    'DECISION PENDING — one or more mandatory eligibility criteria still need evidence, clarification, or a status update before a bid/no-bid call can be made responsibly.'
};

export async function generateReportWorkbook(tenderId: string): Promise<Buffer> {
  const tender = await db.tender.findUniqueOrThrow({
    where: { id: tenderId },
    include: {
      eligibilityCriteria: { include: { evidenceFile: true }, orderBy: [{ mandatory: 'desc' }, { category: 'asc' }] },
      submissionDocuments: { include: { mappedCompanyFile: true }, orderBy: [{ mandatory: 'desc' }, { name: 'asc' }] },
      riskItems: { orderBy: { riskLevel: 'asc' } },
      extractedFields: {
        where: { supersededById: null },
        include: { sourceFile: true },
        orderBy: { fieldKey: 'asc' }
      }
    }
  });

  const verdict = computeEligibilityVerdict(tender.eligibilityCriteria);
  const screeningKeys = new Set(FIELD_PATTERNS.filter((f) => f.group === 'screening').map((f) => f.key));
  const screeningFields = tender.extractedFields.filter((f) => screeningKeys.has(f.fieldKey));

  const mandatoryCriteria = tender.eligibilityCriteria.filter((c) => c.mandatory);
  const mandatoryDocs = tender.submissionDocuments.filter((d) => d.mandatory);
  const openMandatoryDocs = mandatoryDocs.filter((d) => d.status !== 'READY' && d.status !== 'SUBMITTED');
  const openMandatoryCriteria = tender.eligibilityCriteria.filter((c) => c.mandatory && c.status !== 'PASS');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tender Intelligence';
  workbook.created = new Date();

  // 1. Management Summary
  const summary = workbook.addWorksheet('Management Summary');
  summary.columns = [
    { header: 'Field', key: 'field', width: 32 },
    { header: 'Value', key: 'value', width: 60 }
  ];
  summary.addRows([
    { field: 'Tender Title', value: tender.title },
    { field: 'Tender Number', value: tender.number ?? 'Not recorded' },
    { field: 'Issuing Authority', value: tender.authority ?? 'Not recorded' },
    { field: 'Issue Date', value: tender.issueDate ?? 'Not recorded' },
    { field: 'Estimated Value', value: tender.estimatedValue ?? 'Not recorded' },
    { field: 'Current Status', value: tender.status.replace(/_/g, ' ') },
    { field: 'Ready-to-Submit Gate Met', value: tender.readyToSubmit ? 'YES' : 'NO' },
    { field: 'Mandatory Eligibility Criteria', value: `${mandatoryCriteria.length - openMandatoryCriteria.length} of ${mandatoryCriteria.length} passed` },
    { field: 'Mandatory Submission Documents', value: `${mandatoryDocs.length - openMandatoryDocs.length} of ${mandatoryDocs.length} ready/submitted` },
    { field: 'Risks Flagged', value: `${tender.riskItems.length} total (${tender.riskItems.filter((r) => r.riskLevel === 'CRITICAL').length} critical, ${tender.riskItems.filter((r) => r.riskLevel === 'HIGH').length} high)` },
    { field: 'Report Generated', value: new Date().toISOString() },
    { field: 'Disclaimer', value: 'This report supports a bid/no-bid decision. It does not guarantee that this tender will be awarded.' }
  ]);
  styleHeader(summary);
  summary.getColumn('value').alignment = { wrapText: true, vertical: 'top' };

  // 2. Bid/No-Bid Recommendation
  const rec = workbook.addWorksheet('Bid-No-Bid Recommendation');
  rec.columns = [{ header: 'Recommendation & Reasons', key: 'text', width: 110 }];
  rec.addRow({ text: `VERDICT: ${verdict.verdict.replace(/_/g, ' ')}` }).font = { bold: true, size: 13 };
  rec.addRow({ text: RECOMMENDATION_TEXT[verdict.verdict] });
  rec.addRow({ text: '' });
  if (verdict.reasons.length > 0) {
    rec.addRow({ text: 'Reasons:' }).font = { bold: true };
    for (const reason of verdict.reasons) rec.addRow({ text: `- ${reason}` });
  } else {
    rec.addRow({ text: 'No open mandatory items — every mandatory criterion is individually verified as PASS.' });
  }
  rec.getColumn('text').alignment = { wrapText: true, vertical: 'top' };

  // 3. Eligibility Matrix
  const matrix = workbook.addWorksheet('Eligibility Matrix');
  matrix.columns = [
    { header: 'Category', key: 'category', width: 30 },
    { header: 'Requirement', key: 'requirement', width: 50 },
    { header: 'Clause / Page', key: 'clause', width: 22 },
    { header: 'Mandatory', key: 'mandatory', width: 12 },
    { header: 'Evidence', key: 'evidence', width: 28 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Owner', key: 'owner', width: 16 },
    { header: 'Due Date', key: 'due', width: 14 }
  ];
  for (const c of tender.eligibilityCriteria) {
    const row = matrix.addRow({
      category: c.category,
      requirement: c.requirementText,
      clause: [c.clause, c.page ? `p.${c.page}` : null].filter(Boolean).join(' / ') || 'Not sectioned',
      mandatory: c.mandatory ? 'MANDATORY' : 'Desirable',
      evidence: c.evidenceFile ? `${c.evidenceFile.label}${c.evidenceNote ? ` — ${c.evidenceNote}` : ''}` : c.evidenceNote ?? 'None on file',
      status: c.status.replace(/_/g, ' '),
      owner: c.owner ?? '',
      due: c.dueDate ? c.dueDate.toISOString().slice(0, 10) : ''
    });
    fillCell(row.getCell('status'), CRITERION_FILL[c.status]);
    row.alignment = { wrapText: true, vertical: 'top' };
  }
  styleHeader(matrix);

  // 4. Screening Fields (with citations)
  const fields = workbook.addWorksheet('Screening Fields');
  fields.columns = [
    { header: 'Field', key: 'field', width: 32 },
    { header: 'Value', key: 'value', width: 50 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Source File', key: 'file', width: 28 },
    { header: 'Page', key: 'page', width: 8 },
    { header: 'Clause', key: 'clause', width: 30 }
  ];
  for (const f of screeningFields) {
    const row = fields.addRow({
      field: f.fieldLabel,
      value: f.status === 'NOT_MENTIONED' ? 'Not mentioned in document' : f.value ?? '',
      status: f.status.replace(/_/g, ' '),
      file: f.sourceFile?.filename ?? (f.clause?.startsWith('Manually entered') ? f.clause : ''),
      page: f.page ?? '',
      clause: f.sourceFile ? f.clause ?? '' : ''
    });
    row.alignment = { wrapText: true, vertical: 'top' };
  }
  styleHeader(fields);

  // 5. Risk Register
  const risks = workbook.addWorksheet('Risk Register');
  risks.columns = [
    { header: 'Risk Level', key: 'level', width: 14 },
    { header: 'Description', key: 'description', width: 55 },
    { header: 'Source', key: 'source', width: 25 },
    { header: 'Mitigation', key: 'mitigation', width: 40 },
    { header: 'Owner', key: 'owner', width: 16 }
  ];
  for (const r of tender.riskItems) {
    const row = risks.addRow({
      level: r.riskLevel,
      description: r.description,
      source: [r.clause, r.page ? `p.${r.page}` : null].filter(Boolean).join(' / ') || 'Not sectioned',
      mitigation: r.mitigation ?? 'Not yet documented',
      owner: r.owner ?? ''
    });
    fillCell(row.getCell('level'), RISK_FILL[r.riskLevel]);
    row.alignment = { wrapText: true, vertical: 'top' };
  }
  styleHeader(risks);

  // 6. Document Index
  const docs = workbook.addWorksheet('Document Index');
  docs.columns = [
    { header: 'Document', key: 'name', width: 30 },
    { header: 'Format Required', key: 'format', width: 30 },
    { header: 'Mandatory', key: 'mandatory', width: 12 },
    { header: 'Status', key: 'status', width: 22 },
    { header: 'Mapped Company File', key: 'mapped', width: 28 },
    { header: 'Mapping Confirmed', key: 'confirmed', width: 16 },
    { header: 'Owner', key: 'owner', width: 16 },
    { header: 'Due Date', key: 'due', width: 14 }
  ];
  for (const d of tender.submissionDocuments) {
    docs.addRow({
      name: d.name,
      format: d.formatSpec ?? 'As per tender format',
      mandatory: d.mandatory ? 'MANDATORY' : 'Desirable',
      status: d.status.replace(/_/g, ' '),
      mapped: d.mappedCompanyFile?.label ?? 'COMPANY INPUT REQUIRED',
      confirmed: d.mappedCompanyFile ? (d.mappingConfirmed ? 'Yes' : 'No — needs confirmation') : '',
      owner: d.owner ?? '',
      due: d.dueDate ? d.dueDate.toISOString().slice(0, 10) : ''
    }).alignment = { wrapText: true, vertical: 'top' };
  }
  styleHeader(docs);

  const openItemsNote = [...openMandatoryCriteria.map((c) => `Eligibility: ${c.category}`), ...openMandatoryDocs.map((d) => `Document: ${d.name}`)];
  if (openItemsNote.length > 0) {
    const audit = workbook.addWorksheet('Outstanding Items');
    audit.columns = [{ header: 'Item still open before this tender could be considered submission-ready', key: 'item', width: 90 }];
    audit.addRow({ item: 'This report is NOT a "ready to submit" clearance. The following mandatory items are still open:' }).font = { bold: true };
    for (const item of openItemsNote) audit.addRow({ item: `- ${item}` });
    audit.getColumn('item').alignment = { wrapText: true, vertical: 'top' };
    styleHeader(audit);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
