import type { NextFunction, Request, Response } from 'express';

export function isAllowedMutationOrigin(
  method: string,
  origin: string | undefined,
  referer: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  const normalizedMethod = method.toUpperCase();
  if (normalizedMethod === 'GET' || normalizedMethod === 'HEAD' || normalizedMethod === 'OPTIONS') {
    return true;
  }

  let requestOrigin: string | undefined;
  if (origin !== undefined) {
    requestOrigin = origin;
  } else if (referer !== undefined) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = undefined;
    }
  }

  return requestOrigin !== undefined && allowedOrigins.includes(requestOrigin);
}

/** Exact provider webhook routes exempt from browser Origin validation; each route must authenticate its provider signature. */
export function isProviderWebhookRequest(method: string, path: string): boolean {
  return (
    method.toUpperCase() === 'POST' &&
    (path === '/api/v1/public/payments/midtrans/notifications' ||
      path === '/api/v1/public/whatsapp/webhook')
  );
}

/** @deprecated Prefer isProviderWebhookRequest for all provider callbacks. */
export function isMidtransWebhookRequest(method: string, path: string): boolean {
  return (
    method.toUpperCase() === 'POST' && path === '/api/v1/public/payments/midtrans/notifications'
  );
}

export function createOriginPolicyMiddleware(allowedOrigins: readonly string[]) {
  return (
    request: Request & { requestId?: string },
    response: Response,
    next: NextFunction,
  ): void => {
    if (isProviderWebhookRequest(request.method, request.path)) {
      next();
      return;
    }
    if (
      !isAllowedMutationOrigin(
        request.method,
        request.headers.origin,
        request.headers.referer,
        allowedOrigins,
      )
    ) {
      response.status(403).json({
        statusCode: 403,
        code: 'ORIGIN_NOT_ALLOWED',
        requestId: request.requestId,
      });
      return;
    }
    next();
  };
}

/**
 * Parse a comma-separated CORS allowlist as concrete serialized HTTP(S) origins.
 * Paths, credentials, wildcard entries, opaque "null" origins, and non-HTTP schemes
 * are rejected so a production deployment cannot accidentally widen the trust boundary.
 */
export function parseCorsOrigins(value: string | undefined): string[] {
  const origins = (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === 'null' || origin.includes('*')) {
      throw new Error(
        'CORS_ORIGINS entries must be exact HTTP(S) origins; wildcard and null are not allowed',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGINS entries must be valid exact HTTP(S) origins');
    }

    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      parsed.origin !== origin
    ) {
      throw new Error(
        'CORS_ORIGINS entries must be exact HTTP(S) origins without credentials, paths, query, or fragments',
      );
    }
  }

  return origins;
}
