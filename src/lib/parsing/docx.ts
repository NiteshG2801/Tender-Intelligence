import mammoth from 'mammoth';
import type { ParsedFile, ParsedSection } from './types';

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, '')).trim();
}

/**
 * DOCX has no fixed page numbers in its content model (pagination is a rendering
 * concern), so sections here are segmented by heading and pageNumber is left
 * undefined rather than invented. Citations for Word-sourced findings fall back
 * to the heading/section reference. Pure/sync so it can be unit tested without
 * a real .docx file.
 */
export function sectionsFromHtml(html: string): { sections: ParsedSection[]; warnings: string[] } {
  const sections: ParsedSection[] = [];
  const blockRegex = /<(h[1-6]|p)[^>]*>([\s\S]*?)<\/\1>/gi;
  let currentHeading: string | undefined;
  let sectionIndex = 0;
  let bodyBuffer: string[] = [];
  let match: RegExpExecArray | null;

  function flush() {
    const text = bodyBuffer.join('\n').trim();
    if (text) {
      sections.push({ sectionIndex: sectionIndex++, heading: currentHeading, text });
    }
    bodyBuffer = [];
  }

  while ((match = blockRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const raw = stripTags(match[2]);
    if (!raw) continue;
    if (tag.startsWith('h')) {
      flush();
      currentHeading = raw;
    } else {
      bodyBuffer.push(raw);
    }
  }
  flush();

  if (sections.length === 0) {
    const plain = stripTags(html).replace(/\s+/g, ' ').trim();
    if (plain) sections.push({ sectionIndex: 0, text: plain });
  }

  return { sections, warnings: [] };
}

export async function parseDocx(buffer: Buffer): Promise<ParsedFile> {
  const { value: html, messages } = await mammoth.convertToHtml({ buffer });
  const mammothWarnings = messages.filter((m) => m.type === 'warning').map((m) => m.message);
  const { sections } = sectionsFromHtml(html);
  return { sections, warnings: mammothWarnings };
}
