import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CatalogMediaController } from './catalog-media.controller.js';
import { CatalogPricingController } from './pricing.controller.js';
import { CatalogSourceController } from './catalog-source.controller.js';
import { CatalogSourceService } from './catalog-source.service.js';
import { MeetingPointPricingService } from './meeting-point.service.js';
import { AddOnPricingService } from './add-on.service.js';
import { PricePackageService } from './package.service.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';
import { TravelProductSnapshotBuilder } from './travel-product-snapshot.builder.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import { TravelProductPublicController } from './travel-product-public.controller.js';
import { DestinationPublicController } from './destination-public.controller.js';
import { DestinationPublicService } from './destination-public.service.js';
import { TravelProductPublicService } from './travel-product-public.service.js';
import { TravelProductAdminController } from './travel-product-admin.controller.js';
import { TravelProductAdminService } from './travel-product-admin.service.js';
import { TravelProductPreviewMediaService } from './travel-product-preview-media.service.js';
import { CatalogItineraryController } from './catalog-itinerary.controller.js';
import { CatalogItineraryService } from './catalog-itinerary.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [
    CatalogMediaController,
    CatalogSourceController,
    CatalogPricingController,
    CatalogItineraryController,
    TravelProductPublicController,
    DestinationPublicController,
    TravelProductAdminController,
  ],
  providers: [
    CatalogSourceService,
    MeetingPointPricingService,
    AddOnPricingService,
    PricePackageService,
    CatalogItineraryService,
    TravelProductSnapshotRegistry,
    TravelProductSnapshotBuilder,
    TravelProductRevisionCoordinator,
    TravelProductPublicService,
    DestinationPublicService,
    TravelProductAdminService,
    TravelProductPreviewMediaService,
  ],
})
export class CatalogModule {}
