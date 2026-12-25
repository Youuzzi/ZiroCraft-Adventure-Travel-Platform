import { Module } from '@nestjs/common';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';
import { WhatsAppWebhookSecurity } from './whatsapp-webhook.security.js';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';
import { WhatsAppRecipientProtectionService } from './whatsapp-recipient-protection.service.js';

@Module({
  providers: [WhatsAppCloudApiClient, WhatsAppWebhookSecurity, ParticipantPiiEncryptionService, WhatsAppRecipientProtectionService],
  exports: [WhatsAppCloudApiClient, WhatsAppWebhookSecurity, WhatsAppRecipientProtectionService],
})
export class WhatsAppModule {}
