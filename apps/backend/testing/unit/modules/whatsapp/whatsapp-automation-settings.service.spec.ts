import { BadRequestException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

const envKeys = [
  'WHATSAPP_API_VERSION',
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
] as const;
const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
afterEach(() => {
  for (const key of envKeys) {
    const value = previousEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
import { WhatsAppAutomationSettingsService } from '../../../../src/modules/whatsapp/whatsapp-automation-settings.service.js';

describe('WhatsAppAutomationSettingsService', () => {
  it('defaults automation to OFF when no AppSetting exists', async () => {
    delete process.env.WHATSAPP_API_VERSION;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
    const service = new WhatsAppAutomationSettingsService(
      prisma as never,
      {} as never,
      {} as never,
    );
    await expect(service.getSettings()).resolves.toMatchObject({
      automationEnabled: false,
      connectionStatus: 'NOT_CONFIGURED',
    });
  });

  it('tests the actual business phone connection and audits only the verified public profile', async () => {
    process.env.WHATSAPP_API_VERSION = 'v24.0';
    process.env.WHATSAPP_ACCESS_TOKEN = 'secret-test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456789012345';
    const tx = {};
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const cloudApi = {
      getPhoneProfile: vi.fn().mockResolvedValue({
        phoneNumberId: '123456789012345',
        displayPhoneNumber: '+62 812-3456-7890',
        verifiedName: 'NUN ADVENTURE',
      }),
    };
    const service = new WhatsAppAutomationSettingsService(
      prisma as never,
      audit as never,
      cloudApi as never,
    );

    await expect(
      service.testConnection('11111111-1111-4111-8111-111111111111', {
        requestId: 'wa-connection-test',
      }),
    ).resolves.toEqual({
      connected: true,
      displayPhoneNumber: '•••• •••• 7890',
      verifiedName: 'NUN ADVENTURE',
    });
    expect(cloudApi.getPhoneProfile).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorUserId: '11111111-1111-4111-8111-111111111111',
        action: 'WHATSAPP_CONNECTION_TESTED',
        entityType: 'INTEGRATION',
        entityId: 'WHATSAPP',
        outcome: 'SUCCESS',
        metadata: { displayPhoneNumber: '•••• •••• 7890', verifiedName: 'NUN ADVENTURE' },
      }),
    );
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('secret-test-token');
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('123456789012345');
  });

  it('revalidates the real business connection before enabling automation', async () => {
    process.env.WHATSAPP_API_VERSION = 'v24.0';
    process.env.WHATSAPP_ACCESS_TOKEN = 'secret-test-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456789012345';
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: '22222222-2222-4222-8222-222222222222',
            setting_value: true,
          },
        ]),
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const cloudApi = {
      getPhoneProfile: vi.fn().mockResolvedValue({
        phoneNumberId: '123456789012345',
        displayPhoneNumber: '+62 812-3456-7890',
        verifiedName: 'NUN ADVENTURE',
      }),
    };
    const service = new WhatsAppAutomationSettingsService(
      prisma as never,
      audit as never,
      cloudApi as never,
    );
    await expect(
      service.setAutomationEnabled(true, '11111111-1111-4111-8111-111111111111', {
        requestId: 'wa-enable',
      }),
    ).resolves.toMatchObject({ automationEnabled: true });
    expect(cloudApi.getPhoneProfile).toHaveBeenCalledOnce();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('does not persist ON when provider credentials are absent', async () => {
    const old = {
      version: process.env.WHATSAPP_API_VERSION,
      token: process.env.WHATSAPP_ACCESS_TOKEN,
      phone: process.env.WHATSAPP_PHONE_NUMBER_ID,
    };
    delete process.env.WHATSAPP_API_VERSION;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prisma = { $transaction: vi.fn() };
    const service = new WhatsAppAutomationSettingsService(
      prisma as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.setAutomationEnabled(true, '11111111-1111-4111-8111-111111111111', {
        requestId: 'test-request',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    if (old.version === undefined) delete process.env.WHATSAPP_API_VERSION;
    else process.env.WHATSAPP_API_VERSION = old.version;
    if (old.token === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
    else process.env.WHATSAPP_ACCESS_TOKEN = old.token;
    if (old.phone === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    else process.env.WHATSAPP_PHONE_NUMBER_ID = old.phone;
  });
});
