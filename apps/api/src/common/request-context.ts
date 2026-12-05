import type { Request } from 'express';
import type { AuthenticatedUser } from '../modules/identity-access/auth/auth.types.js';

export interface ApiRequest extends Request {
  requestId: string;
  auth?: AuthenticatedUser;
}

export interface AuditRequestContext {
  requestId: string;
  sourceIp?: string | undefined;
  userAgent?: string | undefined;
}

export function auditRequestContext(request: ApiRequest): AuditRequestContext {
  return {
    requestId: request.requestId,
    sourceIp: request.ip,
    userAgent: request.get('user-agent')?.slice(0, 512),
  };
}
