import { Module } from '@nestjs/common';
import { PublicAccessGrantService } from './public-access-grant.service.js';

@Module({
  providers: [PublicAccessGrantService],
  exports: [PublicAccessGrantService],
})
export class PublicAccessModule {}
