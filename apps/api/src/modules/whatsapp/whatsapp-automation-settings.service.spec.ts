import { BadRequestException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

const envKeys = ['WHATSAPP_API_VERSION', 'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'] as const;
const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
afterEach(() => { for (const key of envKeys) { const value = previousEnv[key]; if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
import { WhatsAppAutomationSettingsService } from './whatsapp-automation-settings.service.js';

describe('WhatsAppAutomationSettingsService', () => {
  it('defaults automation to OFF when no AppSetting exists', async () => {
    delete process.env.WHATSAPP_API_VERSION; delete process.env.WHATSAPP_ACCESS_TOKEN; delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
    const service = new WhatsAppAutomationSettingsService(prisma as never, {} as never);
    await expect(service.getSettings()).resolves.toMatchObject({ automationEnabled: false, connectionStatus: 'NOT_CONFIGURED' });
  });

  it('does not persist ON when provider credentials are absent', async () => {
    const old = { version: process.env.WHATSAPP_API_VERSION, token: process.env.WHATSAPP_ACCESS_TOKEN, phone: process.env.WHATSAPP_PHONE_NUMBER_ID };
    delete process.env.WHATSAPP_API_VERSION; delete process.env.WHATSAPP_ACCESS_TOKEN; delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prisma = { $transaction: vi.fn() };
    const service = new WhatsAppAutomationSettingsService(prisma as never, {} as never);
    await expect(service.setAutomationEnabled(true, '11111111-1111-4111-8111-111111111111', { requestId: 'test-request' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    if (old.version === undefined) delete process.env.WHATSAPP_API_VERSION; else process.env.WHATSAPP_API_VERSION = old.version;
    if (old.token === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN; else process.env.WHATSAPP_ACCESS_TOKEN = old.token;
    if (old.phone === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID; else process.env.WHATSAPP_PHONE_NUMBER_ID = old.phone;
  });
});
