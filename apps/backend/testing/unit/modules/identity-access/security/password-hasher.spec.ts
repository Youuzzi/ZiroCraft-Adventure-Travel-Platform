import { describe, expect, it } from 'vitest';
import { PasswordHasher } from '../../../../../src/modules/identity-access/security/password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('creates a salted scrypt hash and verifies the original password', async () => {
    const first = await hasher.hash('correct horse battery staple');
    const second = await hasher.hash('correct horse battery staple');

    expect(first).not.toBe(second);
    await expect(hasher.verify('correct horse battery staple', first)).resolves.toBe(true);
    await expect(hasher.verify('correct horse battery staple', second)).resolves.toBe(true);
  });

  it('rejects an incorrect password and malformed hash', async () => {
    const hash = await hasher.hash('a-strong-password');

    await expect(hasher.verify('wrong-password', hash)).resolves.toBe(false);
    await expect(hasher.verify('anything', 'not-a-password-hash')).resolves.toBe(false);
  });

  it('rejects an empty password when hashing', async () => {
    await expect(hasher.hash('')).rejects.toThrow('Password must not be empty');
  });
});
