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

export function createOriginPolicyMiddleware(allowedOrigins: readonly string[]) {
  return (
    request: Request & { requestId?: string },
    response: Response,
    next: NextFunction,
  ): void => {
    if (!isAllowedMutationOrigin(
      request.method,
      request.headers.origin,
      request.headers.referer,
      allowedOrigins,
    )) {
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
