import { Module } from '@nestjs/common';
import { MediaStorageGateway } from './media-storage.gateway.js';

@Module({
  providers: [MediaStorageGateway],
  exports: [MediaStorageGateway],
})
export class MediaModule {}
