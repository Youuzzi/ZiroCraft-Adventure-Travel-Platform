import { Module } from '@nestjs/common';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client.js';

@Module({
  providers: [WhatsAppCloudApiClient],
  exports: [WhatsAppCloudApiClient],
})
export class WhatsAppModule {}
