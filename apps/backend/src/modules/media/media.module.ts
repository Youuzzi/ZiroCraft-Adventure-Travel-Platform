import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ClamAvDaemonClient } from './clamav-daemon.client.js';
import { MediaDeliveryDatabase } from './media-delivery.database.js';
import { MediaCleanupDatabase } from './media-cleanup.database.js';
import { MediaCleanupWorker } from './media-cleanup.worker.js';
import { MediaCacheInvalidationDatabase } from './media-cache-invalidation.database.js';
import { MediaCacheInvalidationWorker } from './media-cache-invalidation.worker.js';
import { MediaDeliveryService } from './media-delivery.service.js';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';
import { MediaPublicReadDatabase } from './media-public-read.database.js';
import { MediaRuntimeService } from './media-runtime.service.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaScanWorker } from './media-scan.worker.js';
import { MediaScannerDatabase } from './media-scanner.database.js';
import { MediaScannerGateway } from './media-scanner.gateway.js';
import { MediaStorageGateway } from './media-storage.gateway.js';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';
import { LocalFilesystemStorageController } from './local-filesystem-storage.controller.js';
import { MediaPublicDeliveryController } from './media-public-delivery.controller.js';
import { MediaVariantDatabase } from './media-variant.database.js';
import { MediaVariantWorker } from './media-variant.worker.js';
import { MediaVisibilityService } from './media-visibility.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [LocalFilesystemStorageController, MediaPublicDeliveryController],
  providers: [
    LocalFilesystemStorageAdapter,
    ClamAvDaemonClient,
    MediaStorageGateway,
    MediaCleanupDatabase,
    MediaCleanupWorker,
    MediaImageProcessingGateway,
    MediaPublicDeliveryGateway,
    MediaRuntimeService,
    MediaLibraryService,
    MediaScannerDatabase,
    MediaScannerGateway,
    MediaScanWorker,
    MediaVariantDatabase,
    MediaVariantWorker,
    MediaCacheInvalidationDatabase,
    MediaCacheInvalidationWorker,
    MediaDeliveryDatabase,
    MediaPublicReadDatabase,
    MediaDeliveryService,
    MediaVisibilityService,
  ],
  exports: [
    MediaStorageGateway,
    MediaImageProcessingGateway,
    MediaRuntimeService,
    MediaDeliveryService,
    MediaVisibilityService,
    MediaLibraryService,
    MediaScanWorker,
    MediaCleanupWorker,
    MediaVariantWorker,
    MediaCacheInvalidationWorker,
  ],
})
export class MediaModule {}
