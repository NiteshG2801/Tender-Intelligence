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
  { label: 'Drawings', synonyms: ['drawing', 'drawings', 'design drawings'] },
  { label: 'Annexures / Appendices', synonyms: ['annexure', 'annex ', 'appendix', 'appendices'] },
  { label: 'Forms / Schedules', synonyms: ['form of tender', 'prescribed format', 'proforma', 'schedule of'] }
];

export interface VolumeCheckSection {
  heading?: string | null;
  text?: string | null;
  pageNumber?: number | null;
}

export interface VolumeCheckInput {
  filename: string;
  sections: VolumeCheckSection[];
}

export interface VolumeEvidence {
  filename: string;
  heading?: string | null;
  pageNumber?: number | null;
}

export interface VolumeStatus {
  label: string;
  detected: boolean;
  evidence?: VolumeEvidence;
}

/**
 * Identifies which standard tender volumes are actually present in the
 * uploaded package, with a filename/heading/page citation for each match --
 * not just which ones look missing. Matches against filenames first (a
 * volume named "BOQ.xlsx" shouldn't need "bill of quantities" to appear
 * inside the file itself), then section headings and full text.
 */
export function checkStandardVolumes(files: VolumeCheckInput[]): VolumeStatus[] {
  return STANDARD_VOLUMES.map((volume) => {
    for (const file of files) {
      const filenameLower = file.filename.toLowerCase();
      if (volume.synonyms.some((syn) => filenameLower.includes(syn))) {
        return { label: volume.label, detected: true, evidence: { filename: file.filename } };
      }
      for (const section of file.sections) {
        const haystack = `${(section.heading ?? '').toLowerCase()} ${(section.text ?? '').toLowerCase()}`;
        if (volume.synonyms.some((syn) => haystack.includes(syn))) {
          return {
            label: volume.label,
            detected: true,
            evidence: { filename: file.filename, heading: section.heading, pageNumber: section.pageNumber }
          };
        }
      }
    }
    return { label: volume.label, detected: false };
  });
}

export function detectMissingVolumes(files: VolumeCheckInput[]): string[] {
  return checkStandardVolumes(files)
    .filter((v) => !v.detected)
    .map((v) => v.label);
}

const ADDENDUM_RE = /(addendum|corrigendum|amendment)[\s_-]*(\d+)?/i;

export function detectAddendum(filename: string): { isAddendum: boolean; seq?: number } {
  const match = filename.match(ADDENDUM_RE);
  if (!match) return { isAddendum: false };
  return { isAddendum: true, seq: match[2] ? parseInt(match[2], 10) : undefined };
}
