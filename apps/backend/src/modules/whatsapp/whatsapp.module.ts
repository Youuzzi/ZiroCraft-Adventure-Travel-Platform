import { Module } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module.js';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';
import { WhatsAppWebhookSecurity } from './whatsapp-webhook.security.js';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';
import { WhatsAppRecipientProtectionService } from './whatsapp-recipient-protection.service.js';
import { WhatsAppDeliveryPersistence } from './whatsapp-delivery.persistence.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { WhatsAppSettingsController } from './whatsapp-settings.controller.js';
import { WhatsAppAutomationSettingsService } from './whatsapp-automation-settings.service.js';
import { OwnerOnlyGuard } from './whatsapp-owner-only.guard.js';
import { WhatsAppDeliveryWorker } from './whatsapp-delivery.worker.js';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller.js';
import { WhatsAppWebhookService } from './whatsapp-webhook.service.js';

@Module({
  imports: [IdentityAccessModule, OutboxModule],
  controllers: [WhatsAppSettingsController, WhatsAppWebhookController],
  providers: [
    OwnerOnlyGuard,
    WhatsAppAutomationSettingsService,
    WhatsAppCloudApiClient,
    WhatsAppWebhookSecurity,
    ParticipantPiiEncryptionService,
    WhatsAppRecipientProtectionService,
    WhatsAppDeliveryPersistence,
    WhatsAppDeliveryWorker,
    WhatsAppWebhookService,
  ],
  exports: [
    WhatsAppCloudApiClient,
    WhatsAppWebhookSecurity,
    WhatsAppRecipientProtectionService,
    WhatsAppDeliveryPersistence,
  ],
})
export class WhatsAppModule {}
