import { Module } from '@nestjs/common';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';
import { WhatsAppWebhookSecurity } from './whatsapp-webhook.security.js';

@Module({
  providers: [WhatsAppCloudApiClient, WhatsAppWebhookSecurity],
  exports: [WhatsAppCloudApiClient, WhatsAppWebhookSecurity],
})
export class WhatsAppModule {}
