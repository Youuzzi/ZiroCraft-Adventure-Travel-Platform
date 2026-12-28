import { describe, expect, it, vi } from 'vitest';
import { AuditService } from '../../../../../src/modules/identity-access/audit/audit.service.js';

describe('AuditService actor provenance', () => {
  it('persists a HUMAN actor with the User ID and no actor reference', async () => {
    const executeRaw = vi.fn().mockResolvedValue(1);
    const service = new AuditService();

    await service.record(
      { $executeRaw: executeRaw } as never,
      {
        actorType: 'HUMAN',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        action: 'AUDIT_TEST',
        entityType: 'USER',
        entityId: '22222222-2222-4222-8222-222222222222',
        outcome: 'SUCCESS',
        requestId: '33333333-3333-4333-8333-333333333333',
      },
    );

    const [template, ...values] = executeRaw.mock.calls[0] as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ];
    expect(template.join(' ')).toContain('actor_type');
    expect(values[0]).toBe('HUMAN');
    expect(values[1]).toBe('11111111-1111-4111-8111-111111111111');
    expect(values[2]).toBeNull();
  });

  it('persists a non-human actor using an opaque reference and no User ID', async () => {
    const executeRaw = vi.fn().mockResolvedValue(1);
    const service = new AuditService();

    await service.record(
      { $executeRaw: executeRaw } as never,
      {
        actorType: 'SYSTEM_WORKER',
        actorReference: 'identity.auth-service',
        action: 'AUTH_LOGIN',
        entityType: 'AUTHENTICATION_ATTEMPT',
        entityId: '22222222-2222-4222-8222-222222222222',
        outcome: 'DENIED',
        requestId: '33333333-3333-4333-8333-333333333333',
      },
    );

    const [, ...values] = executeRaw.mock.calls[0] as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ];
    expect(values[0]).toBe('SYSTEM_WORKER');
    expect(values[1]).toBeNull();
    expect(values[2]).toBe('identity.auth-service');
  });

  it('preserves the complete 500-character audit reason', async () => {
    const executeRaw = vi.fn().mockResolvedValue(1);
    const service = new AuditService();
    const reason = 'R'.repeat(500);
    await service.record(
      { $executeRaw: executeRaw } as never,
      {
        actorType: 'HUMAN',
        actorUserId: '11111111-1111-4111-8111-111111111111',
        action: 'FINANCE_REPORT_EXPORT_REQUESTED',
        entityType: 'FINANCE_REPORT_EXPORT_JOB',
        entityId: '22222222-2222-4222-8222-222222222222',
        outcome: 'SUCCESS',
        requestId: '33333333-3333-4333-8333-333333333333',
        reason,
      },
    );
    const [, ...values] = executeRaw.mock.calls[0] as unknown as [TemplateStringsArray, ...unknown[]];
    expect(values[8]).toBe(reason);
  });

  it('rejects blank non-human actor references before persistence', async () => {
    const executeRaw = vi.fn().mockResolvedValue(1);
    const service = new AuditService();

    await expect(
      service.record(
        { $executeRaw: executeRaw } as never,
        {
          actorType: 'PROVIDER',
          actorReference: '   ',
          action: 'PROVIDER_CALLBACK',
          entityType: 'PAYMENT',
          entityId: '22222222-2222-4222-8222-222222222222',
          outcome: 'FAILED',
          requestId: '33333333-3333-4333-8333-333333333333',
        },
      ),
    ).rejects.toThrow('Audit actor reference is invalid');

    expect(executeRaw).not.toHaveBeenCalled();
  });
});