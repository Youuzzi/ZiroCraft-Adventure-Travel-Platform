import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CmsMediaController } from './cms-media.controller.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CmsMediaController],
})
export class CmsModule {}
