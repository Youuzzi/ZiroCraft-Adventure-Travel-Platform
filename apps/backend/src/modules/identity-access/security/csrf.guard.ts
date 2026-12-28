import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { ApiRequest } from '../../../common/request-context.js';
import { readSessionToken } from '../auth/session-cookie.js';
import { CsrfTokenService } from './csrf-token.service.js';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly csrf: CsrfTokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const sessionToken = readSessionToken(request.headers.cookie);
    const suppliedToken = request.headers['x-csrf-token'];
    if (!sessionToken) return true;
    if (
      typeof suppliedToken !== 'string' ||
      !this.csrf.verify(sessionToken, suppliedToken)
    ) {
      throw new ForbiddenException({ code: 'CSRF_TOKEN_INVALID' });
    }
    return true;
  }
}
