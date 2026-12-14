import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiRequest } from '../../../common/request-context.js';
import { REQUIRED_PERMISSIONS } from './permissions.decorator.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    ) ?? [];

    if (required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<ApiRequest>();
    if (!request.auth) {
      throw new UnauthorizedException('Authentication required');
    }

    const granted = new Set(request.auth.permissions);
    if (!required.every((permission) => granted.has(permission))) {
      throw new ForbiddenException('Insufficient permission');
    }

    return true;
  }
}
