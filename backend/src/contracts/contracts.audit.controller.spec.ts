import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ContractsController } from './contracts.controller';

describe('ContractsController organization audit history', () => {
  const auditRecord = {
    id: 'audit-1',
    actorUserId: 'user-1',
    action: 'CONTRACT_CREATED',
    entityType: 'CONTRACT',
    entityId: 'contract-1',
    metadata: null,
    createdAt: new Date('2026-12-28T10:00:00.000Z'),
  };

  function setup(role: string) {
    const prisma = {
      organizationMember: {
        findUnique: jest.fn().mockResolvedValue({ organizationId: 'org-1', role }),
      },
      auditLog: {
        findMany: jest.fn().mockResolvedValue([auditRecord]),
      },
    };
    const controller = new ContractsController(prisma as any, {} as any);
    return { controller, prisma };
  }

  it('returns the newest organization audit records for an owner', async () => {
    const { controller, prisma } = setup('OWNER');
    const result = await controller.listOrganizationAuditLogs(
      { user: { id: 'user-1' } } as any,
      'org-1',
      '25',
    );

    expect(result).toEqual([auditRecord]);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      orderBy: { createdAt: 'desc' },
      take: 25,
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
  });

  it('rejects members without administrator access', async () => {
    const { controller, prisma } = setup('REVIEWER');
    await expect(controller.listOrganizationAuditLogs(
      { user: { id: 'user-1' } } as any,
      'org-1',
    )).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('rejects limits outside the supported range', async () => {
    const { controller, prisma } = setup('OWNER');
    await expect(controller.listOrganizationAuditLogs(
      { user: { id: 'user-1' } } as any,
      'org-1',
      '101',
    )).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.organizationMember.findUnique).not.toHaveBeenCalled();
  });
});
