import { Module } from '@nestjs/common';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';
import { WhatsAppWebhookSecurity } from './whatsapp-webhook.security.js';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';
import { WhatsAppRecipientProtectionService } from './whatsapp-recipient-protection.service.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { WhatsAppSettingsController } from './whatsapp-settings.controller.js';
import { WhatsAppAutomationSettingsService } from './whatsapp-automation-settings.service.js';
import { OwnerOnlyGuard } from './whatsapp-owner-only.guard.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [WhatsAppSettingsController],
  providers: [OwnerOnlyGuard, WhatsAppAutomationSettingsService, [WhatsAppCloudApiClient, WhatsAppWebhookSecurity, ParticipantPiiEncryptionService, WhatsAppRecipientProtectionService],
  exports: [WhatsAppCloudApiClient, WhatsAppWebhookSecurity, WhatsAppRecipientProtectionService],
})
export class WhatsAppModule {}
