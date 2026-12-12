import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';
import { MediaRuntimeService } from './media-runtime.service.js';
import { MediaScanWorker } from './media-scan.worker.js';
import { MediaScannerDatabase } from './media-scanner.database.js';
import { MediaScannerGateway } from './media-scanner.gateway.js';
import { MediaStorageGateway } from './media-storage.gateway.js';
import { MediaVariantDatabase } from './media-variant.database.js';
import { MediaVariantWorker } from './media-variant.worker.js';

@Module({
  imports: [IdentityAccessModule],
  providers: [
    MediaStorageGateway,
    MediaImageProcessingGateway,
    MediaRuntimeService,
    MediaScannerDatabase,
    MediaScannerGateway,
    MediaScanWorker,
    MediaVariantDatabase,
    MediaVariantWorker,
  ],
  exports: [MediaStorageGateway, MediaImageProcessingGateway, MediaRuntimeService],
})
export class MediaModule {}
