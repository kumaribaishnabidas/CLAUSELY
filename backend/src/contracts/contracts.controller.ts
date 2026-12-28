import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ContractStatus } from '@prisma/client';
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
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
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
    return this.prisma.contract.create({
      data: {
        organizationId,
        title: body.title.trim(),
        counterparty: body.counterparty?.trim(),
      },
    });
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
      include: { versions: { orderBy: { version: 'desc' } } },
    });
    if (!contract) throw new NotFoundException('Contract was not found.');
    return contract;
  }
}
