import 'reflect-metadata';
import { PrismaClient, DocumentProcessingStatus } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';
import pdfParse from 'pdf-parse';
import { segmentParagraphs } from './contracts/clause-segmentation';
import { createClauseAnalysisProvider, validateClauseAnalysisSuggestions } from './contracts/clause-analysis.provider';
import { findChangedClauseSequences, findRemovedClauseSequences } from './contracts/clause-reconciliation';
import { resolveFinalContractProcessingStatus } from './contracts/contract-processing-status';

const prisma = new PrismaClient();
const pollIntervalMs = Number(process.env.DOCUMENT_WORKER_POLL_MS ?? 3000);
const staleProcessingMs = Number(process.env.DOCUMENT_WORKER_STALE_MS ?? 30 * 60 * 1000);
const storageRoot = resolve(process.env.CONTRACT_STORAGE_DIR ?? './var/contracts');
let stopping = false;
const clauseAnalysisProvider = createClauseAnalysisProvider();

async function processNextDocument(): Promise<boolean> {
  const staleBefore = new Date(Date.now() - staleProcessingMs);
  const claimable = {
    OR: [
      { processingStatus: DocumentProcessingStatus.PENDING },
      { processingStatus: DocumentProcessingStatus.PROCESSING, updatedAt: { lt: staleBefore } },
    ],
  };
  const candidate = await prisma.contractVersion.findFirst({
    where: claimable,
    orderBy: { createdAt: 'asc' },
    select: { id: true, contractId: true, storageKey: true },
  });
  if (!candidate) return false;

  const claim = await prisma.contractVersion.updateMany({
    where: { id: candidate.id, ...claimable },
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
    // Run analysis before opening the database transaction so remote inference never
    // holds database locks while waiting on network I/O.
    const providerSuggestions = await clauseAnalysisProvider.analyze(clauses);
    const suggestions = validateClauseAnalysisSuggestions(clauses, providerSuggestions);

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
      // Reconcile by stable sequence rather than deleting all clauses. An identical
      // source segment keeps its human review; a changed segment is reset to pending.
      const existingClauses = await tx.contractClause.findMany({
        where: { contractVersionId: candidate.id },
        select: {
          sequence: true,
          text: true,
          startOffset: true,
          endOffset: true,
          category: true,
          reviewStatus: true,
          reviewedByUserId: true,
          reviewedAt: true,
        },
      });
      const existingBySequence = new Map(
        existingClauses.map((clause) => [clause.sequence, clause]),
      );
      const currentSequences = clauses.map((clause) => clause.sequence);
      const changedSequences = findChangedClauseSequences(existingClauses, clauses);
      const removedSequences = findRemovedClauseSequences(existingClauses, clauses);
      await tx.contractClause.deleteMany({
        where: {
          contractVersionId: candidate.id,
          ...(currentSequences.length > 0 ? { sequence: { notIn: currentSequences } } : {}),
        },
      });
      for (const clause of clauses) {
        const existing = existingBySequence.get(clause.sequence);
        const sourceUnchanged = existing &&
          existing.text === clause.text &&
          existing.startOffset === clause.startOffset &&
          existing.endOffset === clause.endOffset;
        await tx.contractClause.upsert({
          where: {
            contractVersionId_sequence: {
              contractVersionId: candidate.id,
              sequence: clause.sequence,
            },
          },
          create: {
            contractVersionId: candidate.id,
            ...clause,
          },
          update: {
            ...clause,
            ...(sourceUnchanged ? {} : {
              category: 'UNCLASSIFIED',
              reviewStatus: 'PENDING',
              reviewedByUserId: null,
              reviewedAt: null,
            }),
          },
        });
      }

      // Keep accepted/rejected decisions across safe retries. Only pending suggestions
      // are regenerated from the immutable uploaded version.
      await tx.clauseAnalysisSuggestion.deleteMany({
        where: {
          contractVersionId: candidate.id,
          OR: [
            { status: 'PENDING' },
            ...([...changedSequences, ...removedSequences].length > 0
              ? [{ sequence: { in: [...changedSequences, ...removedSequences] } }]
              : []),
          ],
        },
      });
      if (suggestions.length > 0) {
        await tx.clauseAnalysisSuggestion.createMany({
          data: suggestions.map((suggestion) => ({
            contractVersionId: candidate.id,
            ...suggestion,
          })),
          skipDuplicates: true,
        });
      }
      const remaining = await tx.contractVersion.count({
        where: {
          contractId: candidate.contractId,
          id: { not: candidate.id },
          processingStatus: { in: [DocumentProcessingStatus.PENDING, DocumentProcessingStatus.PROCESSING] },
        },
      });
      const failedVersions = await tx.contractVersion.count({
        where: { contractId: candidate.contractId, processingStatus: DocumentProcessingStatus.FAILED },
      });
      const contractStatus = resolveFinalContractProcessingStatus(remaining, failedVersions);
      if (contractStatus !== 'PROCESSING') {
        await tx.contract.updateMany({
          where: { id: candidate.contractId, status: 'PROCESSING' },
          data: { status: contractStatus },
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
      const failedVersions = await tx.contractVersion.count({
        where: { contractId: candidate.contractId, processingStatus: DocumentProcessingStatus.FAILED },
      });
      const contractStatus = resolveFinalContractProcessingStatus(remaining, failedVersions);
      if (contractStatus !== 'PROCESSING') {
        await tx.contract.updateMany({
          where: { id: candidate.contractId, status: 'PROCESSING' },
          data: { status: contractStatus },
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
  if (!Number.isInteger(staleProcessingMs) || staleProcessingMs < 60_000) {
    throw new Error('DOCUMENT_WORKER_STALE_MS must be an integer of at least 60000.');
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
