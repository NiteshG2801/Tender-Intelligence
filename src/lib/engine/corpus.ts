import { db } from '@/lib/db';
import type { CorpusChunk } from './types';

export async function buildCorpus(tenderId: string): Promise<CorpusChunk[]> {
  const files = await db.tenderFile.findMany({
    where: { tenderId, parseStatus: 'PARSED' },
    include: { sections: { orderBy: { sectionIndex: 'asc' } } },
    orderBy: { uploadedAt: 'asc' }
  });

  const chunks: CorpusChunk[] = [];
  for (const file of files) {
    for (const section of file.sections) {
      if (!section.text.trim()) continue;
      chunks.push({
        fileId: file.id,
        filename: file.filename,
        page: section.pageNumber,
        heading: section.heading,
        isAddendum: file.isAddendum,
        addendumSeq: file.addendumSeq,
        uploadedAt: file.uploadedAt,
        text: section.text
      });
    }
  }
  return chunks;
}
