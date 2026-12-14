import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const COST = 32_768;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const MAX_MEMORY = 64 * 1024 * 1024;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      {
        N: COST,
        r: BLOCK_SIZE,
        p: PARALLELIZATION,
        maxmem: MAX_MEMORY,
      },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key as Buffer);
      },
    );
  });
}

@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    if (password.length === 0) {
      throw new Error('Password must not be empty');
    }

    const salt = randomBytes(SALT_LENGTH);
    const key = await deriveKey(password, salt);

    return [
      '',
      'scrypt',
      `N=${COST},r=${BLOCK_SIZE},p=${PARALLELIZATION}`,
      salt.toString('base64url'),
      key.toString('base64url'),
    ].join('$');
  }

  async verify(password: string, encodedHash: string): Promise<boolean> {
    const parts = encodedHash.split('$');
    if (parts.length !== 5 || parts[1] !== 'scrypt') {
      return false;
    }

    if (parts[2] !== `N=${COST},r=${BLOCK_SIZE},p=${PARALLELIZATION}`) {
      return false;
    }

    if (!parts[3] || !parts[4]) {
      return false;
    }

    try {
      const salt = Buffer.from(parts[3], 'base64url');
      const expected = Buffer.from(parts[4], 'base64url');
      if (salt.length !== SALT_LENGTH || expected.length !== KEY_LENGTH) {
        return false;
      }

      const actual = await deriveKey(password, salt);
      return timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }
}
