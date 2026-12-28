import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { createHmac, randomBytes } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';

type GrantExecutor = Pick<PrismaService, '$executeRaw' | '$queryRaw'>;
interface StatusRow {
  status: string;
}
interface ExpiryRow {
  expires_at: Date;
}

function configuredInteger(name: string, fallback: number, min: number, max: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

@Injectable()
export class PublicAccessGrantService {
  getBookingGrantExpiry(departureEndAt: Date, bookingTerminalAt: Date | null): Date {
    const graceDays = configuredInteger('PUBLIC_BOOKING_ACCESS_GRACE_DAYS', 30, 1, 365);
    const base = Math.max(
      departureEndAt.getTime(),
      bookingTerminalAt?.getTime() ?? departureEndAt.getTime(),
    );
    const expiry = new Date(base + graceDays * 86_400_000);
    if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now()) {
      throw new ConflictException('Booking access grant expiry has elapsed');
    }
    return expiry;
  }

  async issueBookingGrant(
    executor: GrantExecutor,
    bookingId: string,
    departureEndAt: Date,
    bookingTerminalAt: Date | null,
  ): Promise<{ token: string; expiresAt: Date }> {
    const bookingRows = await executor.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE
    `;
    if (!bookingRows[0]) throw new NotFoundException('Booking not found');
    const token = this.newToken();
    const digest = this.digest(token, 'booking');
    const expiry = this.getBookingGrantExpiry(departureEndAt, bookingTerminalAt);
    const rows = await executor.$queryRaw<ExpiryRow[]>`
      INSERT INTO public_booking_access_grants (
        booking_id, access_token_hash, expires_at, created_at, updated_at
      )
      VALUES (${bookingId}::uuid, ${digest}, ${expiry}, NOW(), NOW())
      ON CONFLICT (booking_id)
      DO UPDATE SET
        access_token_hash = EXCLUDED.access_token_hash,
        expires_at = EXCLUDED.expires_at,
        revoked_at = NULL,
        last_used_at = NULL,
        updated_at = NOW()
      RETURNING expires_at
    `;
    if (!rows[0]) throw new Error('Booking access grant persistence failed');
    return { token, expiresAt: rows[0].expires_at };
  }

  async issuePrivateTripRequestGrant(
    executor: GrantExecutor,
    requestId: string,
  ): Promise<{ token: string; expiresAt: Date }> {
    const requests = await executor.$queryRaw<StatusRow[]>`
      SELECT status FROM private_trip_requests WHERE id = ${requestId}::uuid FOR UPDATE
    `;
    const request = requests[0];
    if (!request) throw new NotFoundException('Private Trip Request not found');
    if (request.status === 'CLOSED' || request.status === 'CONVERTED') {
      throw new ConflictException('Closed or converted Request cannot receive public access');
    }

    const ttlDays = configuredInteger('PUBLIC_PRIVATE_TRIP_ACCESS_TTL_DAYS', 180, 1, 180);
    const token = this.newToken();
    const digest = this.digest(token, 'private-trip-request');

    // Revoke the previous row first so each new grant receives its own 180-day window.
    await executor.$executeRaw`
      UPDATE public_private_trip_request_access_grants
      SET revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
      WHERE private_trip_request_id = ${requestId}::uuid AND revoked_at IS NULL
    `;

    const rows = await executor.$queryRaw<ExpiryRow[]>`
      INSERT INTO public_private_trip_request_access_grants (
        private_trip_request_id, access_token_hash, expires_at, created_at, updated_at
      )
      VALUES (
        ${requestId}::uuid, ${digest}, NOW() + (${ttlDays} * INTERVAL '1 day'), NOW(), NOW()
      )
      RETURNING expires_at
    `;
    if (!rows[0]) throw new Error('Private Trip Request access grant persistence failed');
    return { token, expiresAt: rows[0].expires_at };
  }

  async validateBookingGrant(
    executor: GrantExecutor,
    bookingId: string,
    token: string,
  ): Promise<boolean> {
    const digest = this.tryDigest(token, 'booking');
    const legacyDigest = this.tryLegacyBookingDigest(token);
    if (!digest && !legacyDigest) return false;
    const rows = await executor.$queryRaw<Array<{ id: string }>>`
      UPDATE public_booking_access_grants
      SET last_used_at = NOW(), updated_at = NOW()
      WHERE booking_id = ${bookingId}::uuid
        AND (access_token_hash = ${digest} OR access_token_hash = ${legacyDigest})
        AND revoked_at IS NULL
        AND expires_at > NOW()
      RETURNING id
    `;
    return rows.length === 1;
  }

  async validatePrivateTripRequestGrant(
    executor: GrantExecutor,
    requestId: string,
    token: string,
  ): Promise<boolean> {
    const digest = this.tryDigest(token, 'private-trip-request');
    if (!digest) return false;
    const rows = await executor.$queryRaw<Array<{ id: string }>>`
      UPDATE public_private_trip_request_access_grants
      SET last_used_at = NOW(), updated_at = NOW()
      WHERE private_trip_request_id = ${requestId}::uuid
        AND access_token_hash = ${digest}
        AND revoked_at IS NULL
        AND expires_at > NOW()
      RETURNING id
    `;
    return rows.length === 1;
  }

  async revokeBookingGrant(executor: GrantExecutor, bookingId: string): Promise<void> {
    await executor.$executeRaw`
      UPDATE public_booking_access_grants
      SET revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
      WHERE booking_id = ${bookingId}::uuid AND revoked_at IS NULL
    `;
  }

  async revokePrivateTripRequestGrant(executor: GrantExecutor, requestId: string): Promise<void> {
    await executor.$executeRaw`
      UPDATE public_private_trip_request_access_grants
      SET revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
      WHERE private_trip_request_id = ${requestId}::uuid AND revoked_at IS NULL
    `;
  }

  bookingCookieName(reference: string): string {
    this.assertBookingReference(reference);
    const prefix =
      process.env.NODE_ENV === 'production' ? '__Secure-booking-access-' : 'zc_booking_access_';
    return prefix + reference;
  }

  bookingCookiePath(reference: string): string {
    this.assertBookingReference(reference);
    return `/api/v1/public/bookings/${reference}`;
  }

  privateTripRequestCookieName(reference: string): string {
    return this.cookieName('private-trip-access', reference);
  }

  setAccessCookie(
    response: Response,
    name: string,
    token: string,
    expiresAt: Date,
    path = '/',
  ): void {
    response.cookie(name, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path,
      expires: expiresAt,
    });
  }

  clearAccessCookie(response: Response, name: string, path = '/'): void {
    response.clearCookie(name, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path,
    });
  }

  private assertBookingReference(reference: string): void {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(reference)) {
      throw new ConflictException('Public access reference is invalid');
    }
  }

  private cookieName(scope: string, reference: string): string {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(reference)) {
      throw new ConflictException('Public access reference is invalid');
    }
    return `__Host-zc-${scope}-${reference}`;
  }

  private newToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private tryLegacyBookingDigest(token: string): Buffer | null {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token) || Buffer.from(token, 'base64url').length !== 32) {
      return null;
    }
    return createHmac('sha256', this.getKey())
      .update('booking-access-token-hash\0')
      .update(token)
      .digest();
  }

  private tryDigest(token: string, scope: 'booking' | 'private-trip-request'): Buffer | null {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token) || Buffer.from(token, 'base64url').length !== 32) {
      return null;
    }
    return this.digest(token, scope);
  }

  private digest(token: string, scope: 'booking' | 'private-trip-request'): Buffer {
    return createHmac('sha256', this.getKey()).update(scope).update('\0').update(token).digest();
  }

  private getKey(): Buffer {
    const encoded = process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    if (!encoded) throw new Error('PUBLIC_ACCESS_TOKEN_HMAC_KEY must be configured');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32 || key.toString('base64') !== encoded) {
      throw new Error('PUBLIC_ACCESS_TOKEN_HMAC_KEY must be a base64-encoded 32-byte key');
    }
    return key;
  }
}
