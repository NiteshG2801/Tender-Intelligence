export interface DetectedBlank {
  index: number;
  label: string;
}

export const BLANK_RUN_RE = /_{4,}/g;

export function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function xmlDecode(text: string): string {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

/**
 * Turns the decoded text immediately preceding a detected blank into a short,
 * human-readable label (e.g. "Name of Bidder:") for the fill-in form. Falls
 * back to a generic "Field N" label when nothing usable precedes the blank
 * (e.g. it's the very first thing on a line) -- the user still sees exactly
 * where it sits via the field's position in the list.
 */
export function labelFromPrecedingText(precedingText: string, index: number): string {
  const cleaned = precedingText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return `Field ${index + 1}`;
  const tail = cleaned.length > 80 ? cleaned.slice(-80) : cleaned;
  return tail.replace(/^[,;.\s]+/, '') || `Field ${index + 1}`;
}
