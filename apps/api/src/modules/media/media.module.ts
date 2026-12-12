import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaRuntimeService } from './media-runtime.service.js';
import { MediaScanWorker } from './media-scan.worker.js';
import { MediaScannerDatabase } from './media-scanner.database.js';
import { MediaScannerGateway } from './media-scanner.gateway.js';
import { MediaStorageGateway } from './media-storage.gateway.js';

@Module({
  imports: [IdentityAccessModule],
  providers: [
    MediaStorageGateway,
    MediaRuntimeService,
    MediaScannerDatabase,
    MediaScannerGateway,
    MediaScanWorker,
  ],
  exports: [MediaStorageGateway, MediaRuntimeService],
})
export class MediaModule {}
