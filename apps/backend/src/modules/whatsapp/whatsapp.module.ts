import { Module } from '@nestjs/common';
import { PaymentModule } from '../payment/payment.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { WhatsAppCloudApiClient } from './cloud-api.client.js';
import { WhatsAppWebhookSecurity } from './webhook.security.js';
import { ParticipantPiiEncryptionService } from '../booking/security/participant-pii-encryption.service.js';
import { WhatsAppRecipientProtectionService } from './recipient-protection.service.js';
import { WhatsAppDeliveryPersistence } from './delivery.persistence.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { WhatsAppSettingsController } from './settings.controller.js';
import { WhatsAppAutomationSettingsService } from './automation-settings.service.js';
import { OwnerOnlyGuard } from './owner-only.guard.js';
import { WhatsAppDeliveryWorker } from './delivery.worker.js';
import { WhatsAppWebhookController } from './webhook.controller.js';
import { WhatsAppWebhookService } from './webhook.service.js';

@Module({
  imports: [IdentityAccessModule, OutboxModule, PaymentModule],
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
