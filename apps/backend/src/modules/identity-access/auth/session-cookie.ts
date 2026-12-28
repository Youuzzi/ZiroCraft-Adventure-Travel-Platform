export const ADMIN_SESSION_COOKIE = 'zc_admin_session';
export const PRODUCTION_ADMIN_SESSION_COOKIE = '__Host-zc_admin_session';

export function sessionCookieName(nodeEnvironment = process.env.NODE_ENV): string {
  return nodeEnvironment === 'production'
    ? PRODUCTION_ADMIN_SESSION_COOKIE
    : ADMIN_SESSION_COOKIE;
}

export function readSessionToken(
  cookieHeader: string | undefined,
  nodeEnvironment = process.env.NODE_ENV,
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }

  const name = sessionCookieName(nodeEnvironment);
  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=');
    if (separator < 0 || segment.slice(0, separator).trim() !== name) {
      continue;
    }

    const value = segment.slice(separator + 1).trim();
    try {
      const decoded = decodeURIComponent(value);
      return /^[A-Za-z0-9_-]{40,100}$/.test(decoded) ? decoded : undefined;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export function buildSessionCookie(
  token: string,
  maxAgeSeconds: number,
  nodeEnvironment = process.env.NODE_ENV,
): string {
  const secure = nodeEnvironment === 'production' ? '; Secure' : '';
  const maxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${sessionCookieName(nodeEnvironment)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookie(nodeEnvironment = process.env.NODE_ENV): string {
  const secure = nodeEnvironment === 'production' ? '; Secure' : '';
  return `${sessionCookieName(nodeEnvironment)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`;
}
