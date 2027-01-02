import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';

@Injectable()
export class OwnerOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    if (request.auth?.isOwner !== true || request.auth.mfaEnabled !== true)
      throw new ForbiddenException({ code: 'WHATSAPP_OWNER_ONLY' });
    return true;
  }
}
