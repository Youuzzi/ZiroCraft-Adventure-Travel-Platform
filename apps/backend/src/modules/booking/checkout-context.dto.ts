import { IsIn, IsInt, IsUUID, Min } from 'class-validator';

export const CHECKOUT_KINDS = ['OPEN_TRIP_BOOKING', 'PRIVATE_TRIP_BOOKING'] as const;
export type CheckoutKind = (typeof CHECKOUT_KINDS)[number];

export class CreateCheckoutContextDto {
  @IsIn(CHECKOUT_KINDS)
  checkoutKind!: CheckoutKind;

  @IsUUID('4')
  departureId!: string;

  @IsInt()
  @Min(1)
  participantCount!: number;
}

export const CHECKOUT_CONTEXT_COOKIE = 'zc_checkout_context';
export const PRODUCTION_CHECKOUT_CONTEXT_COOKIE = '__Host-zc_checkout_context';

export function checkoutContextCookieName(nodeEnvironment = process.env.NODE_ENV): string {
  return nodeEnvironment === 'production'
    ? PRODUCTION_CHECKOUT_CONTEXT_COOKIE
    : CHECKOUT_CONTEXT_COOKIE;
}

export function readCheckoutContextToken(
  cookieHeader: string | undefined,
  nodeEnvironment = process.env.NODE_ENV,
): string | undefined {
  if (!cookieHeader) return undefined;
  const name = checkoutContextCookieName(nodeEnvironment);
  let found = false;
  let token: string | undefined;

  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=');
    if (separator < 0 || segment.slice(0, separator).trim() !== name) continue;
    if (found) return undefined;
    found = true;
    try {
      const decoded = decodeURIComponent(segment.slice(separator + 1).trim());
      if (!/^[A-Za-z0-9_-]{43}$/.test(decoded) || Buffer.from(decoded, 'base64url').length !== 32) {
        return undefined;
      }
      token = decoded;
    } catch {
      return undefined;
    }
  }
  return token;
}

export function buildCheckoutContextCookie(
  token: string,
  absoluteExpiresAt: Date,
  nodeEnvironment = process.env.NODE_ENV,
): string {
  const maxAge = Math.max(0, Math.floor((absoluteExpiresAt.getTime() - Date.now()) / 1000));
  const secure = nodeEnvironment === 'production' ? '; Secure' : '';
  return (
    checkoutContextCookieName(nodeEnvironment) +
    '=' +
    encodeURIComponent(token) +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    maxAge +
    '; Expires=' +
    absoluteExpiresAt.toUTCString() +
    secure
  );
}
