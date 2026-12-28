import 'reflect-metadata';
import { PrismaClient, DocumentProcessingStatus } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';
import pdfParse from 'pdf-parse';

const prisma = new PrismaClient();
const pollIntervalMs = Number(process.env.DOCUMENT_WORKER_POLL_MS ?? 3000);
const storageRoot = resolve(process.env.CONTRACT_STORAGE_DIR ?? './var/contracts');
let stopping = false;

function segmentParagraphs(source: string): Array<{
  sequence: number;
  text: string;
  startOffset: number;
  endOffset: number;
}> {
  const segments: Array<{
    sequence: number;
    text: string;
    startOffset: number;
    endOffset: number;
  }> = [];

  const matches = source.matchAll(/\\S[\\s\\S]*?(?=\\n[ \\t]*\\n|$)/g);
  for (const match of matches) {
    if (match.index === undefined) continue;
    let endOffset = match.index + match[0].length;
    while (endOffset > match.index && /\\s/.test(source[endOffset - 1])) {
      endOffset -= 1;
    }
    if (endOffset <= match.index) continue;
    segments.push({
      sequence: segments.length + 1,
      text: source.slice(match.index, endOffset),
      startOffset: match.index,
      endOffset,
    });
  }
  return segments;
}

async function processNextDocument(): Promise<boolean> {
  const candidate = await prisma.contractVersion.findFirst({
    where: { processingStatus: DocumentProcessingStatus.PENDING },
    orderBy: { createdAt: 'asc' },
    select: { id: true, contractId: true, storageKey: true },
  });
  if (!candidate) return false;

  const claim = await prisma.contractVersion.updateMany({
    where: { id: candidate.id, processingStatus: DocumentProcessingStatus.PENDING },
    data: { processingStatus: DocumentProcessingStatus.PROCESSING, processingError: null },
  });
  if (claim.count !== 1) return true;

  try {
    const filePath = resolve(storageRoot, candidate.storageKey);
    if (isAbsolute(candidate.storageKey) || !filePath.startsWith(storageRoot + sep)) {
      throw new Error('Stored document path is outside the configured storage directory.');
    }

    const buffer = await readFile(filePath);
    const parsed = await pdfParse(buffer);
    const extractedText = parsed.text.replace(/\u0000/g, '').trim();
    if (!extractedText) {
      throw new Error('No searchable text was found. Scanned PDFs require OCR, which is not enabled.');
    }

    const clauses = segmentParagraphs(extractedText);
    await prisma.$transaction(async (tx) => {
      await tx.contractVersion.update({
        where: { id: candidate.id },
        data: {
          extractedText,
          processingStatus: DocumentProcessingStatus.COMPLETED,
          processingError: null,
          processedAt: new Date(),
        },
      });
      await tx.contractClause.deleteMany({
        where: { contractVersionId: candidate.id },
      });
      if (clauses.length > 0) {
        await tx.contractClause.createMany({
          data: clauses.map((clause) => ({
            contractVersionId: candidate.id,
            ...clause,
          })),
        });
      }
      const remaining = await tx.contractVersion.count({
        where: {
          contractId: candidate.contractId,
          id: { not: candidate.id },
          processingStatus: { in: [DocumentProcessingStatus.PENDING, DocumentProcessingStatus.PROCESSING] },
        },
      });
      if (remaining === 0) {
        await tx.contract.updateMany({
          where: { id: candidate.contractId, status: 'PROCESSING' },
          data: { status: 'READY_FOR_REVIEW' },
        });
      }
    });
    process.stdout.write(`Processed contract version ${candidate.id}\n`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown document processing failure';
    await prisma.$transaction(async (tx) => {
      await tx.contractVersion.update({
        where: { id: candidate.id },
        data: {
          processingStatus: DocumentProcessingStatus.FAILED,
          processingError: message.slice(0, 2000),
          processedAt: new Date(),
        },
      });
      const remaining = await tx.contractVersion.count({
        where: {
          contractId: candidate.contractId,
          id: { not: candidate.id },
          processingStatus: { in: [DocumentProcessingStatus.PENDING, DocumentProcessingStatus.PROCESSING] },
        },
      });
      if (remaining === 0) {
        await tx.contract.updateMany({
          where: { id: candidate.contractId, status: 'PROCESSING' },
          data: { status: 'FAILED' },
        });
      }
    });
    process.stderr.write(`Document processing failed for ${candidate.id}: ${message}\n`);
  }
  return true;
}

process.on('SIGINT', () => { stopping = true; });
process.on('SIGTERM', () => { stopping = true; });

async function main(): Promise<void> {
  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 250) {
    throw new Error('DOCUMENT_WORKER_POLL_MS must be an integer of at least 250.');
  }
  await prisma.$connect();
  process.stdout.write('CLAUSELY document worker started.\n');
  try {
    while (!stopping) {
      const foundWork = await processNextDocument();
      if (!foundWork && !stopping) {
        await new Promise((resolvePromise) => setTimeout(resolvePromise, pollIntervalMs));
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(async (error: unknown) => {
  process.stderr.write(`Document worker stopped: ${String(error)}\n`);
  await prisma.$disconnect();
  process.exitCode = 1;
});
