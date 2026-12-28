import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ContractStatus } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedRequest, JwtAccessGuard } from '../auth/jwt-access.guard';
import { ContractDocumentService } from './contract-document.service';

class UpdateContractDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  counterparty?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsDateString()
  renewalDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  noticePeriodDays?: number;
}

class ReviewClauseDto {
  @IsString()
  @IsIn([
    'PAYMENT',
    'TERMINATION',
    'CONFIDENTIALITY',
    'LIABILITY',
    'INDEMNIFICATION',
    'INTELLECTUAL_PROPERTY',
    'DATA_PROTECTION',
    'GOVERNING_LAW',
    'RENEWAL',
    'GENERAL',
  ])
  category!: string;

  @IsString()
  @IsIn(['CONFIRMED', 'REJECTED'])
  reviewStatus!: 'CONFIRMED' | 'REJECTED';
}


class DecideClauseSuggestionDto {
  @IsString()
  @IsIn(['ACCEPTED', 'REJECTED'])
  status!: 'ACCEPTED' | 'REJECTED';
}

class CreateContractDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  counterparty?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsDateString()
  renewalDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  noticePeriodDays?: number;
}

@Controller('contracts')
@UseGuards(JwtAccessGuard)
export class ContractsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: ContractDocumentService,
  ) {}

  /**
   * Resolve the organization from verified membership. A user with more than
   * one workspace must select it explicitly using X-Organization-Id.
   */
  private async organizationIdFor(
    userId: string,
    requestedOrganizationId?: string,
  ): Promise<string> {
    if (requestedOrganizationId?.trim()) {
      const membership = await this.prisma.organizationMember.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: requestedOrganizationId.trim(),
          },
        },
        select: { organizationId: true },
      });
      if (!membership) {
        throw new NotFoundException('Organization was not found for this account.');
      }
      return membership.organizationId;
    }

    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      take: 2,
      select: { organizationId: true },
    });

    if (memberships.length === 0) {
      throw new NotFoundException('No organization is associated with this account.');
    }
    if (memberships.length > 1) {
      throw new BadRequestException(
        'Select an organization using the X-Organization-Id header.',
      );
    }
    return memberships[0].organizationId;
  }

  @Get()
  async list(
    @Req() req: AuthenticatedRequest,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('status') status?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    if (status && !Object.values(ContractStatus).includes(status as ContractStatus)) {
      throw new BadRequestException('The supplied contract status is invalid.');
    }

    return this.prisma.contract.findMany({
      where: {
        organizationId,
        ...(status ? { status: status as ContractStatus } : {}),
      },
      include: { versions: { orderBy: { version: 'desc' }, take: 1, select: {
          id: true,
          version: true,
          fileName: true,
          mimeType: true,
          checksum: true,
          processingStatus: true,
          processedAt: true,
          createdAt: true,
        } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateContractDto,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    return this.prisma.$transaction(async (tx) => {
      const contract = await tx.contract.create({
        data: {
          organizationId,
          title: body.title.trim(),
          counterparty: body.counterparty?.trim(),
          expiryDate: body.expiryDate ? new Date(`${body.expiryDate.slice(0, 10)}T00:00:00.000Z`) : undefined,
          renewalDate: body.renewalDate ? new Date(`${body.renewalDate.slice(0, 10)}T00:00:00.000Z`) : undefined,
          noticePeriodDays: body.noticePeriodDays,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: req.user.id,
          action: 'CONTRACT_CREATED',
          entityType: 'CONTRACT',
          entityId: contract.id,
        },
      });
      return contract;
    });
  }

  @Patch(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateContractDto,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    if (body.title === undefined && body.counterparty === undefined && body.expiryDate === undefined && body.renewalDate === undefined && body.noticePeriodDays === undefined) {
      throw new BadRequestException('At least one contract field must be supplied.');
    }
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN', 'REVIEWER'].includes(membership.role)) {
      throw new NotFoundException('Contract was not found for this account.');
    }

    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.contract.update({
        where: { id: contract.id },
        data: {
          ...(body.title !== undefined ? { title: body.title.trim() } : {}),
          ...(body.counterparty !== undefined
            ? { counterparty: body.counterparty.trim() || null }
            : {}),
          ...(body.expiryDate !== undefined ? { expiryDate: new Date(`${body.expiryDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
          ...(body.renewalDate !== undefined ? { renewalDate: new Date(`${body.renewalDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
          ...(body.noticePeriodDays !== undefined ? { noticePeriodDays: body.noticePeriodDays } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: req.user.id,
          action: 'CONTRACT_UPDATED',
          entityType: 'CONTRACT',
          entityId: contract.id,
          metadata: {
            changedFields: [
              ...(body.title !== undefined ? ['title'] : []),
              ...(body.counterparty !== undefined ? ['counterparty'] : []),
              ...(body.expiryDate !== undefined ? ['expiryDate'] : []),
              ...(body.renewalDate !== undefined ? ['renewalDate'] : []),
              ...(body.noticePeriodDays !== undefined ? ['noticePeriodDays'] : []),
            ],
          },
        },
      });
      return updated;
    });
  }

  @Post(':id/versions/upload')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  }))
  async uploadVersion(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN', 'REVIEWER'].includes(membership.role)) {
      throw new NotFoundException('Contract was not found for this account.');
    }
    if (!file) throw new BadRequestException('A PDF file must be provided in the file field.');
    return this.documents.uploadVersion(id, organizationId, req.user.id, file);
  }

  @Post(':id/archive')
  async archive(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
      throw new NotFoundException('Contract was not found for this account.');
    }

    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true, status: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');
    if (contract.status === 'ARCHIVED') return { id: contract.id, status: 'ARCHIVED' };

    return this.prisma.$transaction(async (tx) => {
      const archived = await tx.contract.update({
        where: { id: contract.id },
        data: { status: 'ARCHIVED' },
        select: { id: true, title: true, status: true, updatedAt: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: req.user.id,
          action: 'CONTRACT_ARCHIVED',
          entityType: 'CONTRACT',
          entityId: contract.id,
        },
      });
      return archived;
    });
  }

  @Patch(':id/versions/:versionId/clauses/:clauseId/review')
  async reviewClause(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Param('clauseId') clauseId: string,
    @Body() body: ReviewClauseDto,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN', 'REVIEWER'].includes(membership.role)) {
      throw new NotFoundException('Contract was not found for this account.');
    }

    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId: contract.id },
      select: { id: true },
    });
    if (!version) throw new NotFoundException('Contract version was not found.');

    const clause = await this.prisma.contractClause.findFirst({
      where: { id: clauseId, contractVersionId: version.id },
      select: { id: true },
    });
    if (!clause) throw new NotFoundException('Clause was not found.');

    return this.prisma.$transaction(async (tx) => {
      const reviewed = await tx.contractClause.update({
        where: { id: clause.id },
        data: {
          category: body.category,
          reviewStatus: body.reviewStatus,
          reviewedByUserId: req.user.id,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: req.user.id,
          action: 'CONTRACT_CLAUSE_REVIEWED',
          entityType: 'CONTRACT_CLAUSE',
          entityId: clause.id,
          metadata: {
            category: body.category,
            reviewStatus: body.reviewStatus,
            contractId: contract.id,
            contractVersionId: version.id,
          },
        },
      });
      return reviewed;
    });
  }


  @Get(':id/versions/:versionId/suggestions')
  async listClauseSuggestions(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('status') status?: string,
  ) {
    if (status && !['PENDING', 'ACCEPTED', 'REJECTED'].includes(status)) {
      throw new BadRequestException('The supplied suggestion status is invalid.');
    }
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');
    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId: contract.id },
      select: { id: true },
    });
    if (!version) throw new NotFoundException('Contract version was not found.');

    return this.prisma.clauseAnalysisSuggestion.findMany({
      where: {
        contractVersionId: version.id,
        ...(status ? { status: status as 'PENDING' | 'ACCEPTED' | 'REJECTED' } : {}),
      },
      orderBy: [{ sequence: 'asc' }, { category: 'asc' }],
    });
  }

  @Patch(':id/versions/:versionId/suggestions/:suggestionId/decision')
  async decideClauseSuggestion(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Param('suggestionId') suggestionId: string,
    @Body() body: DecideClauseSuggestionDto,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN', 'REVIEWER'].includes(membership.role)) {
      throw new NotFoundException('Contract was not found for this account.');
    }
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');
    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId: contract.id },
      select: { id: true },
    });
    if (!version) throw new NotFoundException('Contract version was not found.');
    const suggestion = await this.prisma.clauseAnalysisSuggestion.findFirst({
      where: { id: suggestionId, contractVersionId: version.id },
    });
    if (!suggestion) throw new NotFoundException('Clause suggestion was not found.');

    return this.prisma.$transaction(async (tx) => {
      const decided = await tx.clauseAnalysisSuggestion.update({
        where: { id: suggestion.id },
        data: { status: body.status },
      });
      if (body.status === 'ACCEPTED') {
        await tx.contractClause.updateMany({
          where: {
            contractVersionId: version.id,
            sequence: suggestion.sequence,
          },
          data: {
            category: suggestion.category,
            reviewStatus: 'CONFIRMED',
            reviewedByUserId: req.user.id,
            reviewedAt: new Date(),
          },
        });
      }
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: req.user.id,
          action: 'CONTRACT_CLAUSE_SUGGESTION_DECIDED',
          entityType: 'CLAUSE_ANALYSIS_SUGGESTION',
          entityId: suggestion.id,
          metadata: {
            status: body.status,
            category: suggestion.category,
            contractId: contract.id,
            contractVersionId: version.id,
          },
        },
      });
      return decided;
    });
  }

  @Get(':id/versions/:versionId/clauses')
  async listVersionClauses(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('offset') offsetValue?: string,
    @Query('limit') limitValue?: string,
  ) {
    const offset = offsetValue === undefined ? 0 : Number(offsetValue);
    const limit = limitValue === undefined ? 100 : Number(limitValue);
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new BadRequestException('offset must be a non-negative integer.');
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new BadRequestException('limit must be an integer between 1 and 500.');
    }

    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId: contract.id },
      select: { id: true, processingStatus: true },
    });
    if (!version) throw new NotFoundException('Contract version was not found.');

    const [total, clauses] = await this.prisma.$transaction([
      this.prisma.contractClause.count({
        where: { contractVersionId: version.id },
      }),
      this.prisma.contractClause.findMany({
        where: { contractVersionId: version.id },
        orderBy: { sequence: 'asc' },
        skip: offset,
        take: limit,
        select: {
          id: true,
          sequence: true,
          text: true,
          startOffset: true,
          endOffset: true,
          category: true,
          reviewStatus: true,
          reviewedByUserId: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return {
      versionId: version.id,
      processingStatus: version.processingStatus,
      clauses,
      total,
      offset,
      limit,
      nextOffset: offset + clauses.length < total ? offset + clauses.length : null,
    };
  }

  @Get(':id/versions/:versionId/text')
  async getVersionText(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('offset') offsetValue?: string,
    @Query('limit') limitValue?: string,
  ) {
    const offset = offsetValue === undefined ? 0 : Number(offsetValue);
    const limit = limitValue === undefined ? 5000 : Number(limitValue);
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new BadRequestException('offset must be a non-negative integer.');
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20000) {
      throw new BadRequestException('limit must be an integer between 1 and 20000.');
    }

    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    const version = await this.prisma.contractVersion.findFirst({
      where: { id: versionId, contractId: contract.id },
      select: {
        id: true,
        version: true,
        fileName: true,
        checksum: true,
        processingStatus: true,
        processingError: true,
        processedAt: true,
        extractedText: true,
        createdAt: true,
      },
    });
    if (!version) throw new NotFoundException('Contract version was not found.');

    const fullText = version.extractedText ?? '';
    const text = fullText.slice(offset, offset + limit);
    const nextOffset = offset + text.length < fullText.length
      ? offset + text.length
      : null;

    return {
      version: {
        id: version.id,
        version: version.version,
        fileName: version.fileName,
        checksum: version.checksum,
        processingStatus: version.processingStatus,
        processingError: version.processingError,
        processedAt: version.processedAt,
        createdAt: version.createdAt,
      },
      text,
      totalCharacters: fullText.length,
      offset,
      limit,
      nextOffset,
    };
  }


  @Get(':id/versions')
  async listVersions(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('offset') offsetValue?: string,
    @Query('limit') limitValue?: string,
  ) {
    const offset = offsetValue === undefined ? 0 : Number(offsetValue);
    const limit = limitValue === undefined ? 20 : Number(limitValue);
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new BadRequestException('offset must be a non-negative integer.');
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100.');
    }

    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');

    const where = { contractId: contract.id };
    const [total, versions] = await this.prisma.$transaction([
      this.prisma.contractVersion.count({ where }),
      this.prisma.contractVersion.findMany({
        where,
        orderBy: { version: 'desc' },
        skip: offset,
        take: limit,
        select: {
          id: true,
          version: true,
          fileName: true,
          mimeType: true,
          checksum: true,
          processingStatus: true,
          processedAt: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      contractId: contract.id,
      versions,
      total,
      offset,
      limit,
      nextOffset: offset + versions.length < total ? offset + versions.length : null,
    };
  }

  @Get('audit-logs')
  async listOrganizationAuditLogs(
    @Req() req: AuthenticatedRequest,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('limit') limitValue?: string,
  ) {
    const limit = limitValue === undefined ? 50 : Number(limitValue);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be an integer between 1 and 100.');
    }
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const membership = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId: req.user.id, organizationId } },
      select: { role: true },
    });
    if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
      throw new NotFoundException('Audit history was not found for this account.');
    }
    return this.prisma.auditLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        actorUserId: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
      },
    });
  }

  @Get('renewals/upcoming')
  async upcomingRenewals(
    @Req() req: AuthenticatedRequest,
    @Headers('x-organization-id') organizationHeader?: string,
    @Query('days') daysQuery?: string,
  ) {
    const days = daysQuery === undefined ? 90 : Number(daysQuery);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      throw new BadRequestException('days must be a whole number from 1 through 365.');
    }
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const end = new Date(today);
    end.setUTCDate(end.getUTCDate() + days);
    const contracts = await this.prisma.contract.findMany({
      where: {
        organizationId,
        status: { not: 'ARCHIVED' },
        OR: [
          { expiryDate: { lte: end } },
          { renewalDate: { lte: end } },
        ],
      },
      select: {
        id: true,
        title: true,
        counterparty: true,
        status: true,
        expiryDate: true,
        renewalDate: true,
        noticePeriodDays: true,
        updatedAt: true,
      },
      orderBy: [{ expiryDate: 'asc' }, { renewalDate: 'asc' }],
      take: 200,
    });
    return {
      windowDays: days,
      asOf: today.toISOString(),
      contracts: contracts.map((contract) => ({
        ...contract,
        expiryState: contract.expiryDate
          ? (contract.expiryDate < today ? 'OVERDUE' : 'UPCOMING')
          : null,
        renewalState: contract.renewalDate
          ? (contract.renewalDate < today ? 'OVERDUE' : 'UPCOMING')
          : null,
      })),
    };
  }

  @Get(':id')
  async getOne(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Headers('x-organization-id') organizationHeader?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id, organizationHeader);
    const contract = await this.prisma.contract.findFirst({
      where: { id, organizationId },
      include: { versions: { orderBy: { version: 'desc' }, select: {
          id: true,
          version: true,
          fileName: true,
          mimeType: true,
          checksum: true,
          processingStatus: true,
          processedAt: true,
          createdAt: true,
        } } },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');
    return contract;
  }
}
