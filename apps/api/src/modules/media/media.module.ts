import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaRuntimeService } from './media-runtime.service.js';
import { MediaStorageGateway } from './media-storage.gateway.js';

@Module({
  imports: [IdentityAccessModule],
  providers: [MediaStorageGateway, MediaRuntimeService],
  exports: [MediaStorageGateway, MediaRuntimeService],
})
export class MediaModule {}
