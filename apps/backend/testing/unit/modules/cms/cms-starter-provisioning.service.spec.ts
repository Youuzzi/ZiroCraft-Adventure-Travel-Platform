import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { CmsTemplateRegistry } from '../../../../src/modules/cms/cms-template.registry.js';
import { SiteConfigurationRegistry } from '../../../../src/modules/cms/site-configuration.registry.js';
import { CmsStarterProvisioningService } from '../../../../src/modules/cms/cms-starter-provisioning.service.js';

const context = {
  requestId: 'request-1',
  sourceIp: '127.0.0.1',
  userAgent: 'test',
};

describe('CmsStarterProvisioningService', () => {
  it('returns a no-op when PRIMARY already exists without inspecting or repairing other starter records', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([{ id: 'site-configuration-1' }]),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const audit = { record: vi.fn() } as unknown as AuditService;
    const service = new CmsStarterProvisioningService(
      prisma,
      audit,
      new CmsTemplateRegistry(),
      new SiteConfigurationRegistry(),
    );

    await expect(service.provision('owner-1', context)).resolves.toEqual({
      provisioned: false,
      reason: 'ALREADY_PROVISIONED',
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('creates all starter pages including TEAM_DIRECTORY, FAQ source, menus and SiteConfiguration in one transaction', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ count: 0n }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const service = new CmsStarterProvisioningService(
      prisma,
      audit,
      new CmsTemplateRegistry(),
      new SiteConfigurationRegistry(),
    );

    const result = await service.provision('owner-1', context);

    expect(result).toMatchObject({
      provisioned: true,
      pageSlugs: [
        'home',
        'gallery',
        'about',
        'contact',
        'team',
        'faq',
        'refund',
        'terms',
        'privacy',
      ],
      faqCount: 8,
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(49);
    expect(audit.record).toHaveBeenCalledOnce();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('aborts atomically when starter slugs, menus or FAQ source records already exist without PRIMARY', async () => {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([{ locked: 1 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ slug: 'refund' }]),
      $executeRaw: vi.fn(),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const audit = { record: vi.fn() } as unknown as AuditService;
    const service = new CmsStarterProvisioningService(
      prisma,
      audit,
      new CmsTemplateRegistry(),
      new SiteConfigurationRegistry(),
    );

    await expect(service.provision('owner-1', context)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
