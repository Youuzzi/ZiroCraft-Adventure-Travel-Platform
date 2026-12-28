import { randomBytes } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceExportArtifactStorage } from '../../../../src/modules/finance-overview/finance-export-artifact-storage.service.js';
describe('FinanceExportArtifactStorage', () => {
  let root: string, backup: string, media: string, storage: FinanceExportArtifactStorage;
  const id = {
    installationId: 'nun-prod-1',
    jobId: '11111111-1111-4111-8111-111111111111',
    reportKey: 'booking-value',
  };
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nun-export-'));
    await mkdir(join(root, 'private'), { mode: 0o700 });
    backup = await mkdtemp(join(tmpdir(), 'nun-backup-'));
    media = await mkdtemp(join(tmpdir(), 'nun-media-'));
    vi.stubEnv('FINANCE_EXPORT_STORAGE_ROOT', join(root, 'private'));
    vi.stubEnv('BACKUP_STORAGE_ROOT', backup);
    vi.stubEnv('MEDIA_STORAGE_ROOT', media);
    vi.stubEnv('FINANCE_EXPORT_ENCRYPTION_KEY_V1', randomBytes(32).toString('base64'));
    vi.stubEnv('FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION', 'v1');
    storage = new FinanceExportArtifactStorage();
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await Promise.all([
      rm(root, { recursive: true, force: true }),
      rm(backup, { recursive: true, force: true }),
      rm(media, { recursive: true, force: true }),
    ]);
  });
  it('stores ciphertext only and authenticates round-trip identity', async () => {
    const plaintext = Buffer.from('currency,amount\nIDR,1000');
    const saved = await storage.store({ ...id, plaintext });
    expect(saved.storageKey).toMatch(/^private\/finance-report-exports\/[a-f0-9]{48}\.enc$/);
    const disk = await readFile(join(root, 'private', saved.storageKey.split('/').at(-1)!));
    expect(disk.toString()).not.toContain('IDR,1000');
    expect((await storage.read({ ...id, ...saved })).equals(plaintext)).toBe(true);
    await expect(
      storage.read({ ...id, jobId: '22222222-2222-4222-8222-222222222222', ...saved }),
    ).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_AUTHENTICATION_FAILED' },
    });
  });
  it('rejects checksum tampering, missing keys and traversal', async () => {
    const saved = await storage.store({ ...id, plaintext: Buffer.from('private') });
    const path = join(root, 'private', saved.storageKey.split('/').at(-1)!);
    const bytes = await readFile(path);
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1;
    await writeFile(path, bytes);
    await expect(storage.read({ ...id, ...saved })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_CHECKSUM_MISMATCH' },
    });
    await expect(
      storage.read({
        ...id,
        storageKey: 'private/finance-report-exports/../outside.enc',
        checksumSha256: saved.checksumSha256,
      }),
    ).rejects.toMatchObject({ response: { code: 'FINANCE_EXPORT_ARTIFACT_KEY_INVALID' } });
    vi.stubEnv('FINANCE_EXPORT_ENCRYPTION_KEY_V1', '');
    await expect(storage.store({ ...id, plaintext: Buffer.from('x') })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ENCRYPTION_KEY_REQUIRED' },
    });
  });
  it('rejects overlapping storage roots and symlinked objects', async () => {
    vi.stubEnv('FINANCE_EXPORT_STORAGE_ROOT', join(backup, 'exports'));
    await expect(storage.store({ ...id, plaintext: Buffer.from('x') })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_STORAGE_ROOT_NOT_ISOLATED' },
    });
    vi.stubEnv('FINANCE_EXPORT_STORAGE_ROOT', join(root, 'private'));
    const saved = await storage.store({ ...id, plaintext: Buffer.from('secret') });
    const path = join(root, 'private', saved.storageKey.split('/').at(-1)!);
    await rm(path);
    await symlink(join(root, 'outside'), path);
    await expect(storage.read({ ...id, ...saved })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_INVALID' },
    });
  });
  it('rejects a symlinked storage root and a root with permissive mode', async () => {
    const target = join(root, 'target');
    await mkdir(target, { mode: 0o700 });
    const linked = join(root, 'linked');
    await symlink(target, linked);
    vi.stubEnv('FINANCE_EXPORT_STORAGE_ROOT', linked);
    await expect(storage.store({ ...id, plaintext: Buffer.from('x') })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_STORAGE_ROOT_INVALID' },
    });
    vi.stubEnv('FINANCE_EXPORT_STORAGE_ROOT', target);
    await chmod(target, 0o755);
    await expect(storage.store({ ...id, plaintext: Buffer.from('x') })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_STORAGE_ROOT_INVALID' },
    });
  });
  it('rejects keys outside the database storage namespace', async () => {
    const saved = await storage.store({ ...id, plaintext: Buffer.from('secret') });
    await expect(
      storage.read({
        ...id,
        storageKey: 'other/' + saved.storageKey.split('/').at(-1)!,
        checksumSha256: saved.checksumSha256,
      }),
    ).rejects.toMatchObject({ response: { code: 'FINANCE_EXPORT_ARTIFACT_KEY_INVALID' } });
  });
  it('deletes all encrypted artifacts and temporary files during restore invalidation', async () => {
    const savedA = await storage.store({ ...id, plaintext: Buffer.from('first') });
    const secondId = { ...id, jobId: '22222222-2222-4222-8222-222222222222' };
    const savedB = await storage.store({ ...secondId, plaintext: Buffer.from('second') });
    const temp = join(root, 'private', '.' + 'a'.repeat(48) + '.tmp');
    await writeFile(temp, 'ciphertext-temp', { mode: 0o600 });
    await storage.deleteAllArtifacts();
    await expect(storage.read({ ...id, ...savedA })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_NOT_FOUND' },
    });
    await expect(storage.read({ ...secondId, ...savedB })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_NOT_FOUND' },
    });
    await expect(readFile(temp)).rejects.toThrow();
    await storage.deleteAllArtifacts();
  });
  it('deletes opaque keys idempotently', async () => {
    const saved = await storage.store({ ...id, plaintext: Buffer.from('secret') });
    await storage.delete(saved.storageKey);
    await storage.delete(saved.storageKey);
    await expect(storage.read({ ...id, ...saved })).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_ARTIFACT_NOT_FOUND' },
    });
  });
});
