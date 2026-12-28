import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ClamAvDaemonClient } from './clamav-daemon.client.js';
import { MediaDeliveryDatabase } from './delivery.database.js';
import { MediaCleanupDatabase } from './cleanup.database.js';
import { MediaCleanupWorker } from './cleanup.worker.js';
import { MediaCacheInvalidationDatabase } from './cache-invalidation.database.js';
import { MediaCacheInvalidationWorker } from './cache-invalidation.worker.js';
import { MediaDeliveryService } from './delivery.service.js';
import { MediaImageProcessingGateway } from './image-processing.gateway.js';
import { MediaPublicDeliveryGateway } from './public-delivery.gateway.js';
import { MediaPublicReadDatabase } from './public-read.database.js';
import { MediaRuntimeService } from './runtime.service.js';
import { MediaLibraryService } from './library.service.js';
import { MediaScanWorker } from './scan.worker.js';
import { MediaScannerDatabase } from './scanner.database.js';
import { MediaScannerGateway } from './scanner.gateway.js';
import { MediaStorageGateway } from './storage.gateway.js';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';
import { LocalFilesystemStorageController } from './local-filesystem-storage.controller.js';
import { MediaPublicDeliveryController } from './public-delivery.controller.js';
import { MediaVariantDatabase } from './variant.database.js';
import { MediaVariantWorker } from './variant.worker.js';
import { MediaVisibilityService } from './visibility.service.js';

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
