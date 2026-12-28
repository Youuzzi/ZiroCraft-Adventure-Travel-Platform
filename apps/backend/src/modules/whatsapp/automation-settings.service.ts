import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';

type AppSettingRow = { id: string; setting_value: unknown };
const SETTING_KEY = 'whatsapp.automation.enabled';
const readEnabled = (value: unknown): boolean => value === true;

function providerConfigured(): boolean {
  const version = process.env.WHATSAPP_API_VERSION?.trim() ?? '';
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim() ?? '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? '';
  return (
    /^v\d+\.\d+$/.test(version) &&
    token.length > 0 &&
    token.length <= 8192 &&
    /^\d{5,32}$/.test(phoneNumberId)
  );
}

function maskBusinessPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  const suffix = digits.slice(-4);
  return suffix ? '•••• •••• ' + suffix : '••••';
}

@Injectable()
export class WhatsAppAutomationSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cloudApi: WhatsAppCloudApiClient,
  ) {}

  async getSettings() {
    const rows = await this.prisma.$queryRaw<AppSettingRow[]>`
      SELECT id::text AS id, setting_value FROM app_settings WHERE setting_key = ${SETTING_KEY} LIMIT 1
    `;
    const configured = providerConfigured();
    return {
      automationEnabled: rows[0] ? readEnabled(rows[0].setting_value) : false,
      connectionConfigured: configured,
      connectionStatus: configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
    };
  }

  async testConnection(actorUserId: string, context: AuditRequestContext) {
    const profile = await this.cloudApi.getPhoneProfile();
    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'WHATSAPP_CONNECTION_TESTED',
        entityType: 'INTEGRATION',
        entityId: 'WHATSAPP',
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: {
          displayPhoneNumber: maskBusinessPhone(profile.displayPhoneNumber),
          verifiedName: profile.verifiedName,
        },
      });
    });
    return {
      connected: true,
      displayPhoneNumber: maskBusinessPhone(profile.displayPhoneNumber),
      verifiedName: profile.verifiedName,
    };
  }

  async setAutomationEnabled(enabled: boolean, actorUserId: string, context: AuditRequestContext) {
    if (enabled && !providerConfigured())
      throw new BadRequestException({ code: 'WHATSAPP_PROVIDER_NOT_CONFIGURED' });
    if (enabled) await this.cloudApi.getPhoneProfile();
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRaw<AppSettingRow[]>`
        SELECT id::text AS id, setting_value FROM app_settings WHERE setting_key = ${SETTING_KEY} FOR UPDATE
      `;
      const previous = existing[0] ? readEnabled(existing[0].setting_value) : false;
      const rows = await tx.$queryRaw<AppSettingRow[]>`
        INSERT INTO app_settings (setting_key, setting_value, updated_by_user_id, updated_at)
        VALUES (${SETTING_KEY}, to_jsonb(${enabled}::boolean), ${actorUserId}::uuid, NOW())
        ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by_user_id = EXCLUDED.updated_by_user_id, updated_at = NOW()
        RETURNING id::text AS id, setting_value
      `;
      const saved = rows[0];
      if (!saved) throw new Error('WhatsApp automation setting persistence failed');
      if (previous !== enabled)
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          action: enabled ? 'WHATSAPP_AUTOMATION_ENABLED' : 'WHATSAPP_AUTOMATION_DISABLED',
          entityType: 'APP_SETTING',
          entityId: saved.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          beforeData: { automationEnabled: previous },
          afterData: { automationEnabled: enabled },
        });
      const configured = providerConfigured();
      return {
        automationEnabled: readEnabled(saved.setting_value),
        connectionConfigured: configured,
        connectionStatus: configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      };
    });
  }
}
