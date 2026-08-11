interface StandardVolume {
  label: string;
  synonyms: string[];
}

const STANDARD_VOLUMES: StandardVolume[] = [
  { label: 'Instructions to Bidders', synonyms: ['instructions to bidders', 'instruction to bidders', 'itb'] },
  { label: 'Conditions of Contract', synonyms: ['conditions of contract', 'general conditions of contract', 'special conditions of contract', 'gcc', 'scc'] },
  { label: 'Bill of Quantities', synonyms: ['bill of quantities', 'boq', 'schedule of quantities', 'schedule of rates'] },
  { label: 'Technical Specifications', synonyms: ['technical specification', 'technical specifications', 'specification of works'] },
  { label: 'Qualification / Eligibility Criteria', synonyms: ['qualification criteria', 'eligibility criteria', 'criteria for qualification'] },
  { label: 'Drawings', synonyms: ['drawing', 'drawings', 'design drawings'] }
];

export interface VolumeCheckInput {
  filename: string;
  sections: { heading?: string | null; text?: string | null }[];
}

export function detectMissingVolumes(files: VolumeCheckInput[]): string[] {
  // Headings alone under-detect badly: PDF-derived sections never carry a
  // heading (pages are tagged by number only, see src/lib/parsing/pdf.ts),
  // so a tender uploaded purely as PDFs -- the common case -- would always
  // report every standard volume missing regardless of what the pages
  // actually say. Searching each section's full text fixes that.
  const haystacks = files.flatMap((f) => [
    f.filename.toLowerCase(),
    ...f.sections.map((s) => (s.heading ?? '').toLowerCase()),
    ...f.sections.map((s) => (s.text ?? '').toLowerCase())
  ]);
  const combined = haystacks.join(' \n ');

  const missing: string[] = [];
  for (const volume of STANDARD_VOLUMES) {
    const found = volume.synonyms.some((syn) => combined.includes(syn));
    if (!found) missing.push(volume.label);
  }
  return missing;
}

const ADDENDUM_RE = /(addendum|corrigendum|amendment)[\s_-]*(\d+)?/i;

export function detectAddendum(filename: string): { isAddendum: boolean; seq?: number } {
  const match = filename.match(ADDENDUM_RE);
  if (!match) return { isAddendum: false };
  return { isAddendum: true, seq: match[2] ? parseInt(match[2], 10) : undefined };
}
