import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_DIGITS = 6;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_WINDOW_STEPS = 1;

function encodeBase32(input: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET[(value >>> bits) & 31];
      value &= (1 << bits) - 1;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const normalized = input.replace(/=+$/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index < 0) {
      throw new Error('Invalid TOTP secret');
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((value >>> bits) & 255);
      value &= (1 << bits) - 1;
    }
  }

  return Buffer.from(output);
}

function codeForCounter(secret: Buffer, counter: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac('sha1', secret).update(counterBuffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

@Injectable()
export class TotpService {
  generateSecret(): string {
    return encodeBase32(randomBytes(20));
  }

  buildOtpAuthUri(secret: string, accountLabel: string): string {
    const issuer = 'ZiroCraft Admin';
    const label = encodeURIComponent(`${issuer}:${accountLabel}`);
    const query = new URLSearchParams({
      secret,
      issuer,
      algorithm: 'SHA1',
      digits: String(TOTP_DIGITS),
      period: String(TOTP_PERIOD_SECONDS),
    });
    return `otpauth://totp/${label}?${query.toString()}`;
  }

  matchCounter(secretText: string, suppliedCode: string, now = Date.now()): number | null {
    if (!/^\d{6}$/.test(suppliedCode)) {
      return null;
    }

    let secret: Buffer;
    try {
      secret = decodeBase32(secretText);
    } catch {
      return false;
    }
    if (secret.length < 16) {
      return false;
    }

    const currentCounter = Math.floor(now / 1000 / TOTP_PERIOD_SECONDS);
    const supplied = Buffer.from(suppliedCode, 'ascii');
    for (let offset = -TOTP_WINDOW_STEPS; offset <= TOTP_WINDOW_STEPS; offset += 1) {
      const expected = Buffer.from(codeForCounter(secret, currentCounter + offset), 'ascii');
      if (timingSafeEqual(expected, supplied)) {
        return currentCounter + offset;
      }
    }
    return false;
  }
}
