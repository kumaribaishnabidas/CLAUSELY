import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';

const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

export interface UploadedContractFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class ContractDocumentService {
  constructor(private readonly prisma: PrismaService) {}

  async uploadVersion(
    contractId: string,
    organizationId: string,
    actorUserId: string,
    file: UploadedContractFile,
  ) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.size === 0) {
      throw new BadRequestException('A non-empty PDF document is required.');
    }
    if (file.size > MAX_DOCUMENT_BYTES || file.buffer.length > MAX_DOCUMENT_BYTES) {
      throw new BadRequestException('The document exceeds the 25 MB upload limit.');
    }
    if (extname(file.originalname).toLowerCase() !== '.pdf' ||
        file.mimetype !== 'application/pdf' ||
        !file.buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)) {
      throw new BadRequestException('Only valid PDF documents are accepted.');
    }

    const contract = await this.prisma.contract.findFirst({
      where: { id: contractId, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    const storageRoot = resolve(process.env.CONTRACT_STORAGE_DIR ?? './var/contracts');
    const storageKey = [
      organizationId,
      contractId,
      `${randomUUID()}.pdf`,
    ].join('/');
    const absolutePath = resolve(storageRoot, storageKey);
    if (!absolutePath.startsWith(`${storageRoot}/`)) {
      throw new InternalServerErrorException('The storage key could not be resolved safely.');
    }

    await mkdir(resolve(absolutePath, '..'), { recursive: true });
    await writeFile(absolutePath, file.buffer, { flag: 'wx', mode: 0o600 });
    const checksum = createHash('sha256').update(file.buffer).digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const latest = await tx.contractVersion.findFirst({
          where: { contractId },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        const version = (latest?.version ?? 0) + 1;
        const saved = await tx.contractVersion.create({
          data: {
            contractId,
            version,
            fileName: basename(file.originalname).slice(0, 255),
            storageKey,
            mimeType: 'application/pdf',
            checksum,
          },
        });
        await tx.contract.update({
          where: { id: contractId },
          data: { status: 'PROCESSING' },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'CONTRACT_VERSION_UPLOADED',
            entityType: 'CONTRACT',
            entityId: contractId,
            metadata: { version, checksum, sizeBytes: file.size },
          },
        });
        return saved;
      });
    } catch (error) {
      await rm(absolutePath, { force: true });
      throw error;
    }
  }
}
