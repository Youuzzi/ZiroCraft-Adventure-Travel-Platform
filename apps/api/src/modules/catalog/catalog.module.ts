import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CatalogMediaController } from './catalog-media.controller.js';
import { CatalogPricingController } from './catalog-pricing.controller.js';
import { CatalogSourceController } from './catalog-source.controller.js';
import { CatalogSourceService } from './catalog-source.service.js';
import { CatalogPricingService } from './catalog-pricing.service.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CatalogMediaController, CatalogSourceController, CatalogPricingController],
  providers: [CatalogSourceService, CatalogPricingService, TravelProductSnapshotRegistry],
})
export class CatalogModule {}
