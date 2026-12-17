import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CatalogMediaController } from './catalog-media.controller.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CatalogMediaController],
})
export class CatalogModule {}
