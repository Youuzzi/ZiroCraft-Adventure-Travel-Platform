import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import type { ApiRequest } from '../../../common/request-context.js';
import { STEP_UP_MAX_AGE_SECONDS } from './step-up.decorator.js';

@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const maxAgeSeconds = this.reflector.getAllAndOverride<number>(
      STEP_UP_MAX_AGE_SECONDS,
      [context.getHandler(), context.getClass()],
    );
    if (maxAgeSeconds === undefined) {
      return true;
    }

    const request = context.switchToHttp().getRequest<ApiRequest>();
    const user = request.auth;
    const verifiedAt = user?.mfaVerifiedAt ? Date.parse(user.mfaVerifiedAt) : Number.NaN;
    const ageMs = Date.now() - verifiedAt;

    if (
      !user?.mfaEnabled ||
      user.mfaMethod !== 'TOTP' ||
      !Number.isFinite(verifiedAt) ||
      ageMs < 0 ||
      ageMs > maxAgeSeconds * 1000
    ) {
      throw new ForbiddenException({
        code: 'MFA_STEP_UP_REQUIRED',
        message: 'Recent MFA verification is required',
      });
    }

    return true;
  }
}
