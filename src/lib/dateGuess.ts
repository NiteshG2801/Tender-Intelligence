import { parse, isValid, differenceInCalendarDays } from 'date-fns';

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
const DATE_RE = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?[\\s/\\-.]+(${MONTHS})[\\s/\\-.,]+(\\d{4})`, 'i');

/**
 * Best-effort date parse out of a free-text clause (we deliberately store
 * extracted dates as raw text per Mandatory Analysis Rule 10 — no silent
 * conversion). Used only for an approximate dashboard countdown; callers
 * must treat a null result as "couldn't tell" rather than "no deadline".
 */
export function guessDateFromText(text: string | null | undefined): Date | null {
  if (!text) return null;
  const match = text.match(DATE_RE);
  if (!match) return null;
  const [, day, month, year] = match;
  const normalized = `${day} ${month.slice(0, 3)} ${year}`;
  const parsed = parse(normalized, 'd MMM yyyy', new Date());
  return isValid(parsed) ? parsed : null;
}

export function daysUntil(date: Date, from: Date): number {
  return differenceInCalendarDays(date, from);
}
