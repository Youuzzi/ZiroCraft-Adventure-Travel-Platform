import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { link, lstat, mkdir, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

interface UploadCapability {
  action: 'upload';
  storageKey: string;
  mimeType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
  checksumSha256: string;
  expiresAt: number;
  nonce: string;
}
interface ReadCapability {
  action: 'read';
  storageKey: string;
  objectVersion: string;
  expiresAt: number;
}
type Capability = UploadCapability | ReadCapability;
interface InspectedObject {
  objectVersion: string;
  sizeBytes: number;
  mimeType: 'image/jpeg' | 'image/png';
  checksumSha256: string;
}

function fail(code: string): never {
  throw new ServiceUnavailableException({ code });
}
function isControlText(value: string): boolean {
  return /[\u0000-\u001f\u007f]/.test(value);
}
function detectMime(prefix: Buffer): 'image/jpeg' | 'image/png' | null {
  if (
    prefix.length >= 8 &&
    prefix.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return 'image/png';
  }
  if (prefix.length >= 3 && prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

/**
 * Private, immutable filesystem storage for a single VPS deployment.
 * The storage root must be a dedicated persistent directory outside the app release.
 */
@Injectable()
export class LocalFilesystemStorageAdapter {
  private configuration(): { root: string; signingKey: Buffer; publicBaseUrl: URL } {
    const rawRoot = process.env.MEDIA_STORAGE_ROOT?.trim();
    const rawKey = process.env.MEDIA_STORAGE_SIGNING_KEY?.trim();
    const rawBase = process.env.MEDIA_STORAGE_PUBLIC_BASE_URL?.trim();
    if (!rawRoot || !rawKey || !rawBase || !isAbsolute(rawRoot) || Buffer.byteLength(rawKey) < 32) {
      fail('MEDIA_LOCAL_STORAGE_NOT_CONFIGURED');
    }
    let publicBaseUrl: URL;
    try {
      publicBaseUrl = new URL(rawBase);
    } catch {
      return fail('MEDIA_LOCAL_STORAGE_NOT_CONFIGURED');
    }
    if (
      (publicBaseUrl.protocol !== 'https:' &&
        !(
          process.env.NODE_ENV === 'test' &&
          ['127.0.0.1', 'localhost'].includes(publicBaseUrl.hostname)
        )) ||
      publicBaseUrl.username ||
      publicBaseUrl.password ||
      publicBaseUrl.hash ||
      publicBaseUrl.search
    ) {
      fail('MEDIA_LOCAL_STORAGE_PUBLIC_URL_INVALID');
    }
    const root = resolve(rawRoot);
    const applicationDirectory = resolve(process.cwd());
    if (root === applicationDirectory || root.startsWith(applicationDirectory + sep)) {
      fail('MEDIA_LOCAL_STORAGE_ROOT_MUST_BE_PERSISTENT');
    }
    return { root, signingKey: Buffer.from(rawKey, 'utf8'), publicBaseUrl };
  }

  async createPublicReference(input: {
    mediaAssetId: string;
    profile: 'PUBLIC_THUMBNAIL' | 'PUBLIC_DISPLAY';
    storageKey: string;
    objectVersion: string;
  }): Promise<{ url: string; objectVersion: string }> {
    const config = this.configuration();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.mediaAssetId,
      ) ||
      !['PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY'].includes(input.profile) ||
      !/^[a-f0-9]{64}$/.test(input.objectVersion)
    )
      fail('MEDIA_PUBLIC_DELIVERY_INVALID_REQUEST');
    this.assertStorageKey(input.storageKey, 'derived');
    const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
    if (inspected.objectVersion !== input.objectVersion || inspected.mimeType !== 'image/png')
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
    const url = new URL(config.publicBaseUrl.toString());
    url.pathname =
      url.pathname.replace(/\/$/, '') +
      '/public/media/' +
      input.mediaAssetId +
      '/' +
      input.profile +
      '/' +
      input.objectVersion;
    return { url: url.toString(), objectVersion: input.objectVersion };
  }

  async createUploadTarget(input: {
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    expiresAt: string;
  }): Promise<{ method: 'PUT'; url: string; headers: Record<string, string>; expiresAt: string }> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'quarantine');
    if (
      !['image/jpeg', 'image/png'].includes(input.mimeType) ||
      !Number.isSafeInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > 10 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/.test(input.checksumSha256)
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_VERIFICATION_REQUEST');
    }
    const expiresAt = new Date(input.expiresAt).getTime();
    if (
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() ||
      expiresAt > Date.now() + 16 * 60_000
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_EXPIRY');
    }
    const capability: UploadCapability = {
      action: 'upload',
      storageKey: input.storageKey,
      mimeType: input.mimeType as UploadCapability['mimeType'],
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      expiresAt,
      nonce: randomBytes(16).toString('hex'),
    };
    const token = this.sign(capability, config.signingKey);
    const base = new URL(config.publicBaseUrl.toString());
    base.pathname = base.pathname.replace(/\/$/, '') + '/internal/media-storage/uploads';
    return {
      method: 'PUT',
      url: base.toString(),
      headers: { 'content-type': capability.mimeType, 'x-media-upload-capability': token },
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  async upload(
    token: string,
    body: Readable,
    contentType: string | undefined,
    contentLength: string | undefined,
  ): Promise<void> {
    const config = this.configuration();
    const capability = this.verify<UploadCapability>(token, 'upload', config.signingKey);
    if (contentType?.split(';', 1)[0]?.trim().toLowerCase() !== capability.mimeType) {
      fail('MEDIA_LOCAL_UPLOAD_CONTENT_TYPE_MISMATCH');
    }
    if (
      contentLength !== undefined &&
      (!/^\d+$/.test(contentLength) || Number(contentLength) !== capability.sizeBytes)
    ) {
      fail('MEDIA_LOCAL_UPLOAD_SIZE_MISMATCH');
    }

    const destination = this.objectPath(config.root, capability.storageKey, 'quarantine');
    const directory = resolve(destination, '..');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = resolve(directory, '.upload-' + capability.nonce + '.tmp');
    const digest = createHash('sha256');
    let bytes = 0;
    let prefix = Buffer.alloc(0);
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > capability.sizeBytes) {
          callback(new Error('MEDIA_LOCAL_UPLOAD_SIZE_EXCEEDED'));
          return;
        }
        digest.update(chunk);
        if (prefix.length < 8)
          prefix = Buffer.concat([prefix, chunk.subarray(0, 8 - prefix.length)]);
        callback(null, chunk);
      },
    });

    try {
      await pipeline(body, limiter, createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
      const checksum = digest.digest('hex');
      if (
        bytes !== capability.sizeBytes ||
        checksum !== capability.checksumSha256 ||
        detectMime(prefix) !== capability.mimeType
      ) {
        fail('MEDIA_LOCAL_UPLOAD_VERIFICATION_FAILED');
      }
      // link() is create-only: an existing object is never overwritten.
      await link(temporary, destination);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      if (error instanceof Error && error.message.startsWith('MEDIA_LOCAL_UPLOAD_')) {
        fail(error.message);
      }
      if ((error as NodeJS.ErrnoException)?.code === 'EEXIST')
        fail('MEDIA_LOCAL_UPLOAD_ALREADY_EXISTS');
      fail('MEDIA_LOCAL_UPLOAD_FAILED');
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
  }

  async writeDerivedObject(input: { storageKey: string; body: Buffer }): Promise<InspectedObject> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'derived');
    if (
      !Buffer.isBuffer(input.body) ||
      input.body.length < 1 ||
      input.body.length > 10 * 1024 * 1024 ||
      detectMime(input.body.subarray(0, 8)) !== 'image/png'
    ) {
      fail('MEDIA_STORAGE_GATEWAY_DERIVED_OBJECT_INVALID');
    }
    const destination = this.objectPath(config.root, input.storageKey, 'derived');
    const directory = resolve(destination, '..');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = resolve(directory, '.derived-' + randomBytes(16).toString('hex') + '.tmp');
    const checksumSha256 = createHash('sha256').update(input.body).digest('hex');
    try {
      await writeFile(temporary, input.body, { flag: 'wx', mode: 0o600 });
      await link(temporary, destination);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'EEXIST') {
        fail('MEDIA_STORAGE_GATEWAY_DERIVED_OBJECT_WRITE_FAILED');
      }
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
    // A retry may encounter its own previously-created immutable object.
    // Accept it only when the exact bytes match; never overwrite an object.
    const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
    if (
      inspected.checksumSha256 !== checksumSha256 ||
      inspected.mimeType !== 'image/png' ||
      inspected.sizeBytes !== input.body.length
    ) {
      fail('MEDIA_STORAGE_GATEWAY_DERIVED_OBJECT_VERIFICATION_FAILED');
    }
    return inspected;
  }

  async verifyUploadedObject(input: {
    storageKey: string;
    expectedSizeBytes: number;
    expectedMimeType: string;
    expectedChecksumSha256: string;
  }): Promise<InspectedObject> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'quarantine');
    const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
    if (
      inspected.sizeBytes !== input.expectedSizeBytes ||
      inspected.mimeType !== input.expectedMimeType ||
      inspected.checksumSha256 !== input.expectedChecksumSha256
    ) {
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED');
    }
    return inspected;
  }

  async verifyObjectAbsent(input: { storageKey: string }): Promise<void> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'quarantine');
    try {
      await lstat(this.objectPath(config.root, input.storageKey, 'quarantine'));
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_ABSENCE_UNCONFIRMED');
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT')
        fail('MEDIA_STORAGE_GATEWAY_OBJECT_ABSENCE_UNCONFIRMED');
    }
  }

  async streamQuarantinedObject(input: {
    storageKey: string;
    objectVersion: string;
    maxSizeBytes: number;
  }): Promise<{
    body: Readable;
    mimeType: 'image/jpeg' | 'image/png';
    sizeBytes: number;
    checksumSha256: string;
  }> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'quarantine');
    if (
      !Number.isSafeInteger(input.maxSizeBytes) ||
      input.maxSizeBytes < 1 ||
      input.maxSizeBytes > 10 * 1024 * 1024
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_READ_REQUEST');
    }
    const inspected = await this.inspect(config.root, input.storageKey, input.maxSizeBytes);
    if (inspected.objectVersion !== input.objectVersion)
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
    return {
      body: createReadStream(this.objectPath(config.root, input.storageKey, 'quarantine')),
      mimeType: inspected.mimeType,
      sizeBytes: inspected.sizeBytes,
      checksumSha256: inspected.checksumSha256,
    };
  }

  async streamVersionedObject(input: {
    storageKey: string;
    objectVersion: string;
    maxSizeBytes: number;
  }): Promise<{ body: Readable; mimeType: 'image/jpeg' | 'image/png'; sizeBytes: number }> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'derived');
    if (
      !Number.isSafeInteger(input.maxSizeBytes) ||
      input.maxSizeBytes < 1 ||
      input.maxSizeBytes > 10 * 1024 * 1024
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_READ_REQUEST');
    }
    const inspected = await this.inspect(config.root, input.storageKey, input.maxSizeBytes);
    if (inspected.objectVersion !== input.objectVersion)
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
    return {
      body: createReadStream(this.objectPath(config.root, input.storageKey, 'derived')),
      mimeType: inspected.mimeType,
      sizeBytes: inspected.sizeBytes,
    };
  }

  async createReadTarget(input: {
    storageKey: string;
    expiresAt: string;
  }): Promise<{ url: string; expiresAt: string }> {
    const config = this.configuration();
    this.assertStorageKey(input.storageKey, 'quarantine');
    const expiresAt = new Date(input.expiresAt).getTime();
    if (
      !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() ||
      expiresAt > Date.now() + 16 * 60_000
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_EXPIRY');
    }
    const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
    const token = this.sign(
      {
        action: 'read',
        storageKey: input.storageKey,
        objectVersion: inspected.objectVersion,
        expiresAt,
      },
      config.signingKey,
    );
    const url = new URL(config.publicBaseUrl.toString());
    url.pathname = url.pathname.replace(/\/$/, '') + '/internal/media-storage/reads/' + token;
    return { url: url.toString(), expiresAt: new Date(expiresAt).toISOString() };
  }

  async createVersionedReadTarget(input: {
    storageKey: string;
    objectVersion: string;
    expiresAt: string;
  }): Promise<{ url: string; expiresAt: string; objectVersion: string }> {
    const target = await this.createReadTarget(input);
    const config = this.configuration();
    const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
    if (inspected.objectVersion !== input.objectVersion)
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
    return { ...target, objectVersion: input.objectVersion };
  }

  async readWithToken(
    token: string,
  ): Promise<{ body: Readable; mimeType: 'image/jpeg' | 'image/png'; sizeBytes: number }> {
    const config = this.configuration();
    const capability = this.verify<ReadCapability>(token, 'read', config.signingKey);
    this.assertStorageKey(capability.storageKey, 'quarantine');
    const inspected = await this.inspect(config.root, capability.storageKey, 10 * 1024 * 1024);
    if (inspected.objectVersion !== capability.objectVersion)
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
    return {
      body: createReadStream(this.objectPath(config.root, capability.storageKey, 'quarantine')),
      mimeType: inspected.mimeType,
      sizeBytes: inspected.sizeBytes,
    };
  }

  async deleteObjectVersion(input: { storageKey: string; objectVersion: string }): Promise<void> {
    const config = this.configuration();
    const kind = input.storageKey.startsWith('private/quarantine/') ? 'quarantine' : 'derived';
    this.assertStorageKey(input.storageKey, kind);
    try {
      const inspected = await this.inspect(config.root, input.storageKey, 10 * 1024 * 1024);
      if (inspected.objectVersion !== input.objectVersion)
        fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH');
      await unlink(this.objectPath(config.root, input.storageKey, kind));
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return;
      throw error;
    }
  }

  private async inspect(
    root: string,
    storageKey: string,
    maxBytes: number,
  ): Promise<InspectedObject> {
    const filePath = this.objectPath(
      root,
      storageKey,
      storageKey.startsWith('private/quarantine/') ? 'quarantine' : 'derived',
    );
    let metadata;
    try {
      metadata = await lstat(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT')
        fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED');
      throw error;
    }
    if (
      !metadata.isFile() ||
      metadata.isSymbolicLink() ||
      metadata.size < 1 ||
      metadata.size > maxBytes
    ) {
      fail('MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED');
    }
    const digest = createHash('sha256');
    let prefix = Buffer.alloc(0);
    let sizeBytes = 0;
    for await (const chunk of createReadStream(filePath)) {
      const value = Buffer.from(chunk);
      sizeBytes += value.length;
      if (sizeBytes > maxBytes) fail('MEDIA_STORAGE_GATEWAY_READ_SIZE_EXCEEDED');
      digest.update(value);
      if (prefix.length < 8) prefix = Buffer.concat([prefix, value.subarray(0, 8 - prefix.length)]);
    }
    const mimeType = detectMime(prefix);
    if (!mimeType) fail('MEDIA_STORAGE_GATEWAY_UNSAFE_READ_TYPE');
    const checksumSha256 = digest.digest('hex');
    return { objectVersion: checksumSha256, sizeBytes, mimeType, checksumSha256 };
  }

  private objectPath(root: string, storageKey: string, kind: 'quarantine' | 'derived'): string {
    this.assertStorageKey(storageKey, kind);
    const path = resolve(root, ...storageKey.split('/'));
    if (!path.startsWith(root + sep)) fail('MEDIA_STORAGE_GATEWAY_INVALID_LOOKUP_REQUEST');
    return path;
  }

  private assertStorageKey(value: string, kind: 'quarantine' | 'derived'): void {
    const prefix = kind === 'quarantine' ? 'private/quarantine/' : 'private/derived/';
    if (
      typeof value !== 'string' ||
      !value.startsWith(prefix) ||
      value.length > 500 ||
      isControlText(value) ||
      value.includes('\\') ||
      value
        .split('/')
        .some((part) => !part || part === '.' || part === '..' || !/^[a-zA-Z0-9._-]+$/.test(part))
    ) {
      fail('MEDIA_STORAGE_GATEWAY_INVALID_LOOKUP_REQUEST');
    }
  }

  private sign(capability: Capability, key: Buffer): string {
    const payload = Buffer.from(JSON.stringify(capability)).toString('base64url');
    const signature = createHmac('sha256', key).update(payload).digest('base64url');
    return payload + '.' + signature;
  }

  private verify<T extends Capability>(token: string, action: T['action'], key: Buffer): T {
    if (
      typeof token !== 'string' ||
      token.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
    ) {
      fail('MEDIA_STORAGE_CAPABILITY_INVALID');
    }
    const separator = token.indexOf('.');
    const payload = token.slice(0, separator);
    const signature = token.slice(separator + 1);
    const expected = createHmac('sha256', key).update(payload).digest();
    let supplied: Buffer;
    try {
      supplied = Buffer.from(signature, 'base64url');
    } catch {
      fail('MEDIA_STORAGE_CAPABILITY_INVALID');
    }
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      fail('MEDIA_STORAGE_CAPABILITY_INVALID');
    }
    let value: unknown;
    try {
      value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      fail('MEDIA_STORAGE_CAPABILITY_INVALID');
    }
    if (
      !value ||
      typeof value !== 'object' ||
      (value as Capability).action !== action ||
      !Number.isSafeInteger((value as Capability).expiresAt) ||
      (value as Capability).expiresAt <= Date.now()
    ) {
      fail('MEDIA_STORAGE_CAPABILITY_EXPIRED_OR_INVALID');
    }
    return value as T;
  }
}
