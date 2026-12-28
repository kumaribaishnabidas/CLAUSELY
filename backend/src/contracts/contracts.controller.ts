import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedRequest, JwtAccessGuard } from '../auth/jwt-access.guard';

class CreateContractDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  counterparty?: string;
}

@Controller('contracts')
@UseGuards(JwtAccessGuard)
export class ContractsController {
  constructor(private readonly prisma: PrismaService) {}

  private async organizationIdFor(userId: string): Promise<string> {
    const membership = await this.prisma.organizationMember.findFirst({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { organizationId: true },
    });
    if (!membership) {
      // No organization is a valid state; callers receive an empty list.
      return '';
    }
    return membership.organizationId;
  }

  @Get()
  async list(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
  ) {
    const organizationId = await this.organizationIdFor(req.user.id);
    if (!organizationId) return [];

    const validStatuses = ['DRAFT', 'PROCESSING', 'READY_FOR_REVIEW', 'ACTIVE', 'ARCHIVED', 'FAILED'];
    const filterStatus = status && validStatuses.includes(status) ? status as
      'DRAFT' | 'PROCESSING' | 'READY_FOR_REVIEW' | 'ACTIVE' | 'ARCHIVED' | 'FAILED' : undefined;

    return this.prisma.contract.findMany({
      where: { organizationId, ...(filterStatus ? { status: filterStatus } : {}) },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() body: CreateContractDto) {
    const organizationId = await this.organizationIdFor(req.user.id);
    if (!organizationId) {
      return { error: 'No organization is associated with this account.' };
    }
    return this.prisma.contract.create({
      data: {
        organizationId,
        title: body.title,
        counterparty: body.counterparty,
      },
    });
  }

  @Get(':id')
  async getOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const organizationId = await this.organizationIdFor(req.user.id);
    if (!organizationId) return null;
    return this.prisma.contract.findFirst({
      where: { id, organizationId },
      include: { versions: { orderBy: { version: 'desc' } } },
    });
  }
}
