import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { readSessionToken } from './session-cookie.js';
import type { ApiRequest } from '../../../common/request-context.js';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const token = readSessionToken(request.headers.cookie);
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    request.auth = await this.auth.authenticateSession(token);
    return true;
  }
}
