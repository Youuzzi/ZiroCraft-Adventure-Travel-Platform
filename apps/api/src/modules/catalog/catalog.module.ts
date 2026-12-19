import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CatalogMediaController } from './catalog-media.controller.js';
import { CatalogSourceController } from './catalog-source.controller.js';
import { CatalogSourceService } from './catalog-source.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CatalogMediaController, CatalogSourceController],
  providers: [CatalogSourceService],
})
export class CatalogModule {}
