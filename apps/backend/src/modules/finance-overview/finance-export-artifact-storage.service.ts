import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, unlink, link, readdir } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { isAbsolute, parse, resolve, sep } from 'node:path';

const VERSIONS = ['v1', 'v2'] as const;
type KeyVersion = (typeof VERSIONS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT = /^[a-z][a-z0-9-]{1,63}$/;
const MAX_BYTES = 20 * 1024 * 1024;
const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const STORAGE_KEY_PREFIX = 'private/finance-report-exports/';

interface Envelope {
  format: 'NUN_FINANCE_EXPORT';
  version: 1;
  keyVersion: KeyVersion;
  nonce: string;
  tag: string;
  ciphertext: string;
}

function fail(code: string): never {
  throw new ServiceUnavailableException({ code });
}

function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(b + sep) || b.startsWith(a + sep);
}

@Injectable()
export class FinanceExportArtifactStorage {
  private config(): { root: string; version: KeyVersion } {
    const raw = process.env.FINANCE_EXPORT_STORAGE_ROOT?.trim();
    const backup = process.env.BACKUP_STORAGE_ROOT?.trim();
    const media = process.env.MEDIA_STORAGE_ROOT?.trim();
    if (!raw || !backup || !media || ![raw, backup, media].every(isAbsolute)) {
      fail('FINANCE_EXPORT_STORAGE_NOT_CONFIGURED');
    }
    const root = resolve(raw);
    const app = resolve(process.cwd());
    if (overlaps(root, app) || overlaps(root, resolve(backup)) || overlaps(root, resolve(media))) {
      fail('FINANCE_EXPORT_STORAGE_ROOT_NOT_ISOLATED');
    }
    const version = process.env.FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION ?? 'v1';
    if (!VERSIONS.includes(version as KeyVersion))
      fail('FINANCE_EXPORT_ENCRYPTION_KEY_VERSION_INVALID');
    return { root, version: version as KeyVersion };
  }

  async assertReady(): Promise<void> {
    const config = this.config();
    this.key(config.version);
    await this.verifyRoot(config.root);
  }

  async store(input: {
    installationId: string;
    jobId: string;
    reportKey: string;
    plaintext: Buffer;
  }): Promise<{ storageKey: string; checksumSha256: string }> {
    const config = this.config();
    this.identity(input);
    if (
      !Buffer.isBuffer(input.plaintext) ||
      input.plaintext.length < 1 ||
      input.plaintext.length > MAX_BYTES
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_SIZE_INVALID');
    }

    await this.verifyRoot(config.root);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(config.version), nonce);
    cipher.setAAD(this.aad(input));
    const ciphertext = Buffer.concat([cipher.update(input.plaintext), cipher.final()]);
    const envelope: Envelope = {
      format: 'NUN_FINANCE_EXPORT',
      version: 1,
      keyVersion: config.version,
      nonce: nonce.toString('base64url'),
      tag: cipher.getAuthTag().toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
    };
    const bytes = Buffer.from(JSON.stringify(envelope));
    const storageKey = STORAGE_KEY_PREFIX + randomBytes(24).toString('hex') + '.enc';
    const destination = this.path(config.root, storageKey);
    const temporary = this.path(config.root, '.' + randomBytes(24).toString('hex') + '.tmp');

    let directory: FileHandle | undefined;
    try {
      directory = await this.openVerifiedRoot(config.root);
      const file = await open(temporary, 'wx', FILE_MODE);
      try {
        const info = await file.stat();
        this.assertPrivateFile(info);
        await file.writeFile(bytes);
        await file.sync();
      } finally {
        await file.close();
      }
      await link(temporary, destination);
      await unlink(temporary);
      await directory.sync();
    } catch {
      fail('FINANCE_EXPORT_ARTIFACT_WRITE_FAILED');
    } finally {
      await unlink(temporary).catch(() => undefined);
      await directory?.close().catch(() => undefined);
    }

    return {
      storageKey,
      checksumSha256: createHash('sha256').update(bytes).digest('hex'),
    };
  }

  async read(input: {
    installationId: string;
    jobId: string;
    reportKey: string;
    storageKey: string;
    checksumSha256: string;
  }): Promise<Buffer> {
    const config = this.config();
    this.identity(input);
    this.keyCheck(input.storageKey);
    if (!/^[a-f0-9]{64}$/.test(input.checksumSha256)) {
      fail('FINANCE_EXPORT_ARTIFACT_CHECKSUM_INVALID');
    }

    await this.verifyRoot(config.root);
    const path = this.path(config.root, input.storageKey);
    let file: FileHandle;
    try {
      file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT')
        fail('FINANCE_EXPORT_ARTIFACT_NOT_FOUND');
      if ((error as NodeJS.ErrnoException)?.code === 'ELOOP')
        fail('FINANCE_EXPORT_ARTIFACT_INVALID');
      fail('FINANCE_EXPORT_ARTIFACT_READ_FAILED');
    }

    let bytes: Buffer;
    try {
      const info = await file.stat();
      this.assertPrivateFile(info);
      if (info.size < 1 || info.size > MAX_BYTES + 4096) fail('FINANCE_EXPORT_ARTIFACT_INVALID');
      bytes = await file.readFile();
      if (bytes.length < 1 || bytes.length > MAX_BYTES + 4096)
        fail('FINANCE_EXPORT_ARTIFACT_INVALID');
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      fail('FINANCE_EXPORT_ARTIFACT_READ_FAILED');
    } finally {
      await file.close();
    }

    const actual = createHash('sha256').update(bytes!).digest();
    const expected = Buffer.from(input.checksumSha256, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      fail('FINANCE_EXPORT_ARTIFACT_CHECKSUM_MISMATCH');
    }

    let envelope: Envelope;
    try {
      envelope = JSON.parse(bytes!.toString('utf8')) as Envelope;
    } catch {
      return fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID');
    }
    if (
      envelope.format !== 'NUN_FINANCE_EXPORT' ||
      envelope.version !== 1 ||
      !VERSIONS.includes(envelope.keyVersion) ||
      typeof envelope.nonce !== 'string' ||
      typeof envelope.tag !== 'string' ||
      typeof envelope.ciphertext !== 'string'
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID');
    }

    const nonce = Buffer.from(envelope.nonce, 'base64url');
    const tag = Buffer.from(envelope.tag, 'base64url');
    const encrypted = Buffer.from(envelope.ciphertext, 'base64url');
    if (
      nonce.length !== 12 ||
      tag.length !== 16 ||
      encrypted.length < 1 ||
      encrypted.length > MAX_BYTES
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID');
    }

    try {
      const decipher = createDecipheriv('aes-256-gcm', this.key(envelope.keyVersion), nonce);
      decipher.setAAD(this.aad(input));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(encrypted), decipher.final()]);
    } catch {
      fail('FINANCE_EXPORT_ARTIFACT_AUTHENTICATION_FAILED');
    }
  }

  async delete(key: string): Promise<void> {
    const config = this.config();
    this.keyCheck(key);
    await this.verifyRoot(config.root);
    const path = this.path(config.root, key);
    let file: FileHandle | undefined;
    try {
      file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      this.assertPrivateFile(await file.stat());
      // The directory is owner-only; the opaque key cannot address paths outside it.
      await unlink(path);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return;
      if ((error as NodeJS.ErrnoException)?.code === 'ELOOP')
        fail('FINANCE_EXPORT_ARTIFACT_INVALID');
      fail('FINANCE_EXPORT_ARTIFACT_DELETE_FAILED');
    } finally {
      await file?.close().catch(() => undefined);
    }
  }

  async deleteAllArtifacts(): Promise<void> {
    const config = this.config();
    await this.verifyRoot(config.root);
    let entries;
    try {
      entries = await readdir(config.root, { withFileTypes: true });
    } catch {
      fail('FINANCE_EXPORT_ARTIFACT_DELETE_FAILED');
    }
    for (const entry of entries) {
      const encrypted = /^[a-f0-9]{48}\.enc$/.test(entry.name);
      const temporary = /^\.[a-f0-9]{48}\.tmp$/.test(entry.name);
      if (!encrypted && !temporary) continue;
      if (!entry.isFile()) fail('FINANCE_EXPORT_ARTIFACT_INVALID');
      if (encrypted) {
        await this.delete(STORAGE_KEY_PREFIX + entry.name);
        continue;
      }
      const path = this.path(config.root, STORAGE_KEY_PREFIX + entry.name);
      let file: FileHandle | undefined;
      try {
        file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        this.assertPrivateFile(await file.stat());
        await unlink(path);
      } catch (error) {
        if (error instanceof ServiceUnavailableException) throw error;
        if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') continue;
        if ((error as NodeJS.ErrnoException)?.code === 'ELOOP')
          fail('FINANCE_EXPORT_ARTIFACT_INVALID');
        fail('FINANCE_EXPORT_ARTIFACT_DELETE_FAILED');
      } finally {
        await file?.close().catch(() => undefined);
      }
    }
  }

  private async verifyRoot(path: string): Promise<void> {
    try {
      const root = resolve(path);
      const parsed = parse(root);
      const components = root.slice(parsed.root.length).split(sep).filter(Boolean);
      let current = parsed.root;
      for (const component of components) {
        current = resolve(current, component);
        const info = await lstat(current);
        if (info.isSymbolicLink() || !info.isDirectory())
          fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID');
      }
      const info = await lstat(root);
      const uid = process.getuid?.();
      if (
        info.isSymbolicLink() ||
        !info.isDirectory() ||
        (Number(info.mode) & 0o777) !== DIRECTORY_MODE ||
        (uid !== undefined && info.uid !== uid)
      ) {
        fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID');
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID');
    }
  }

  private async openVerifiedRoot(path: string): Promise<FileHandle> {
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW,
    );
    try {
      const info = await handle.stat();
      const uid = process.getuid?.();
      if (
        !info.isDirectory() ||
        (Number(info.mode) & 0o777) !== DIRECTORY_MODE ||
        (uid !== undefined && info.uid !== uid)
      ) {
        fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID');
      }
      return handle;
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  private assertPrivateFile(info: Awaited<ReturnType<FileHandle['stat']>>): void {
    const uid = process.getuid?.();
    if (
      !info.isFile() ||
      (Number(info.mode) & 0o777) !== FILE_MODE ||
      (uid !== undefined && info.uid !== uid)
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_INVALID');
    }
  }

  private path(root: string, key: string): string {
    const filename = key.startsWith(STORAGE_KEY_PREFIX)
      ? key.slice(STORAGE_KEY_PREFIX.length)
      : key;
    if (!/^(?:[a-f0-9]{48}\.enc|\.[a-f0-9]{48}\.tmp)$/.test(filename)) {
      fail('FINANCE_EXPORT_ARTIFACT_KEY_INVALID');
    }
    const path = resolve(root, filename);
    if (!path.startsWith(root + sep)) fail('FINANCE_EXPORT_ARTIFACT_KEY_INVALID');
    return path;
  }

  private keyCheck(key: string): void {
    if (
      typeof key !== 'string' ||
      !key.startsWith(STORAGE_KEY_PREFIX) ||
      !/^[a-f0-9]{48}\.enc$/.test(key.slice(STORAGE_KEY_PREFIX.length))
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_KEY_INVALID');
    }
  }

  private identity(input: { installationId: string; jobId: string; reportKey: string }): void {
    if (
      typeof input.installationId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(input.installationId) ||
      !UUID.test(input.jobId) ||
      !REPORT.test(input.reportKey)
    ) {
      fail('FINANCE_EXPORT_ARTIFACT_IDENTITY_INVALID');
    }
  }

  private aad(input: { installationId: string; jobId: string; reportKey: string }): Buffer {
    return Buffer.from(
      ['nun-finance-export', 'v1', input.installationId, input.jobId, input.reportKey].join(':'),
    );
  }

  private key(version: KeyVersion): Buffer {
    const name = `FINANCE_EXPORT_ENCRYPTION_KEY_${version.toUpperCase()}`;
    const encoded = process.env[name];
    if (!encoded) fail('FINANCE_EXPORT_ENCRYPTION_KEY_REQUIRED');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) fail('FINANCE_EXPORT_ENCRYPTION_KEY_INVALID');
    return key;
  }
}
