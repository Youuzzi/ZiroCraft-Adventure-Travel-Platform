import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Readable, Transform } from 'node:stream';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';

export interface MediaUploadTarget {
  method: 'PUT' | 'POST';
  url: string;
  headers: Record<string, string>;
  expiresAt: string;
}

export interface MediaReadTarget {
  url: string;
  expiresAt: string;
  objectVersion?: string;
}

export interface VersionedMediaReadTarget extends MediaReadTarget {
  objectVersion: string;
}

function hasControlCharacters(value: string): boolean {
  return Array.from(value).some((character) => character.charCodeAt(0) < 32);
}

export interface VerifiedMediaObject {
  objectVersion: string;
  sizeBytes: number;
  mimeType: string;
  checksumSha256: string;
}

/**
 * Provider-neutral boundary to the private object-storage gateway.
 * Domain modules own authorization and MediaAsset lifecycle; this adapter
 * only brokers short-lived, opaque storage capabilities.
 */
@Injectable()
export class MediaStorageGateway {
  constructor(@Optional() private readonly local?: LocalFilesystemStorageAdapter) {}

  private localAdapter(): LocalFilesystemStorageAdapter {
    if (!this.local)
      throw new ServiceUnavailableException({ code: 'MEDIA_LOCAL_STORAGE_NOT_AVAILABLE' });
    return this.local;
  }

  private useLocalAdapter(): boolean {
    return process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() === 'local';
  }

  async createUploadTarget(input: {
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    expiresAt: string;
  }): Promise<MediaUploadTarget> {
    if (this.useLocalAdapter()) return this.localAdapter().createUploadTarget(input);
    const result = await this.request<MediaUploadTarget>('/v1/upload-targets', {
      ...input,
      createOnly: true,
    });
    if (result.method !== 'PUT' && result.method !== 'POST') {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
    this.assertTargetUrl(result.url);
    this.assertExpiry(result.expiresAt, input.expiresAt);
    if (!result.headers || typeof result.headers !== 'object' || Array.isArray(result.headers)) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
    for (const [name, value] of Object.entries(result.headers)) {
      if (
        !/^(content-type|content-md5|x-amz-[a-z0-9-]+|x-goog-[a-z0-9-]+|x-storage-[a-z0-9-]+)$/i.test(
          name,
        ) ||
        typeof value !== 'string' ||
        value.length > 2000 ||
        hasControlCharacters(value)
      ) {
        throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
      }
    }
    return {
      method: result.method,
      url: result.url,
      headers: { ...result.headers },
      expiresAt: result.expiresAt,
    };
  }

  async verifyUploadedObject(input: {
    storageKey: string;
    expectedSizeBytes: number;
    expectedMimeType: string;
    expectedChecksumSha256: string;
  }): Promise<VerifiedMediaObject> {
    if (this.useLocalAdapter()) return this.localAdapter().verifyUploadedObject(input);
    if (
      !Number.isInteger(input.expectedSizeBytes) ||
      input.expectedSizeBytes < 1 ||
      typeof input.expectedMimeType !== 'string' ||
      input.expectedMimeType.length > 160 ||
      !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(input.expectedMimeType) ||
      !/^[a-f0-9]{64}$/i.test(input.expectedChecksumSha256)
    ) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_INVALID_VERIFICATION_REQUEST',
      });
    }
    const result = await this.request<VerifiedMediaObject>('/v1/objects/verify-upload', input);
    if (
      typeof result.objectVersion !== 'string' ||
      !result.objectVersion.trim() ||
      result.objectVersion.length > 500 ||
      hasControlCharacters(result.objectVersion) ||
      result.sizeBytes !== input.expectedSizeBytes ||
      typeof result.mimeType !== 'string' ||
      result.mimeType.length > 160 ||
      hasControlCharacters(result.mimeType) ||
      result.mimeType.toLowerCase() !== input.expectedMimeType.toLowerCase() ||
      result.checksumSha256?.toLowerCase() !== input.expectedChecksumSha256.toLowerCase()
    ) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED',
      });
    }
    return result;
  }

  async writeDerivedObject(input: {
    storageKey: string;
    body: Buffer;
  }): Promise<VerifiedMediaObject> {
    if (this.useLocalAdapter()) return this.localAdapter().writeDerivedObject(input);
    throw new ServiceUnavailableException({
      code: 'MEDIA_STORAGE_GATEWAY_LOCAL_DERIVED_WRITE_REQUIRED',
    });
  }

  async verifyObjectAbsent(input: { storageKey: string }): Promise<void> {
    if (this.useLocalAdapter()) return this.localAdapter().verifyObjectAbsent(input);
    if (
      !input.storageKey.startsWith('private/quarantine/') ||
      input.storageKey.length > 500 ||
      hasControlCharacters(input.storageKey)
    ) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_INVALID_LOOKUP_REQUEST',
      });
    }
    const result = await this.request<{ storageKey: string; objectVersions: unknown }>(
      '/v1/objects/inspect',
      input,
    );
    if (
      result.storageKey !== input.storageKey ||
      !Array.isArray(result.objectVersions) ||
      result.objectVersions.length !== 0
    ) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_OBJECT_ABSENCE_UNCONFIRMED',
      });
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
    if (this.useLocalAdapter()) return this.localAdapter().streamQuarantinedObject(input);
    throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_LOCAL_STREAM_REQUIRED' });
  }

  async streamVersionedObject(input: {
    storageKey: string;
    objectVersion: string;
    maxSizeBytes: number;
  }): Promise<{ body: Readable; mimeType: 'image/jpeg' | 'image/png'; sizeBytes: number | null }> {
    if (this.useLocalAdapter()) return this.localAdapter().streamVersionedObject(input);
    this.assertObjectVersion(input.objectVersion);
    if (
      !input.storageKey.startsWith('private/derived/') ||
      input.storageKey.length > 500 ||
      hasControlCharacters(input.storageKey) ||
      !Number.isSafeInteger(input.maxSizeBytes) ||
      input.maxSizeBytes < 1 ||
      input.maxSizeBytes > 10 * 1024 * 1024
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_READ_REQUEST' });
    }

    const base = process.env.MEDIA_STORAGE_GATEWAY_URL;
    const key = process.env.MEDIA_STORAGE_GATEWAY_API_KEY;
    if (!base || !key)
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    let endpoint: URL;
    try {
      endpoint = new URL('/v1/object-versions/read', base);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    }
    if (
      endpoint.protocol !== 'https:' &&
      !(process.env.NODE_ENV === 'test' && endpoint.hostname === '127.0.0.1')
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REQUIRES_HTTPS' });
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ storageKey: input.storageKey, objectVersion: input.objectVersion }),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_UNAVAILABLE' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REDIRECT_REJECTED' });
    }
    if (!response.ok || !response.body) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_READ_FAILED' });
    }

    const rawMimeType = response.headers
      .get('content-type')
      ?.split(';', 1)[0]
      ?.trim()
      .toLowerCase();
    if (rawMimeType !== 'image/jpeg' && rawMimeType !== 'image/png') {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_UNSAFE_READ_TYPE' });
    }
    const contentEncoding = response.headers.get('content-encoding');
    if (contentEncoding && contentEncoding.toLowerCase() !== 'identity') {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_READ_ENCODING_UNSUPPORTED',
      });
    }
    const lengthHeader = response.headers.get('content-length');
    const sizeBytes = lengthHeader === null ? null : Number(lengthHeader);
    if (
      sizeBytes !== null &&
      (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > input.maxSizeBytes)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_READ_SIZE_INVALID' });
    }

    let streamedBytes = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        streamedBytes += chunk.length;
        if (streamedBytes > input.maxSizeBytes) {
          callback(new Error('MEDIA_STORAGE_GATEWAY_READ_SIZE_EXCEEDED'));
          return;
        }
        callback(null, chunk);
      },
    });
    const body = Readable.fromWeb(
      response.body as import('node:stream/web').ReadableStream<Uint8Array>,
    ).pipe(limiter);
    return { body, mimeType: rawMimeType, sizeBytes };
  }

  async createReadTarget(input: {
    storageKey: string;
    expiresAt: string;
  }): Promise<MediaReadTarget> {
    if (this.useLocalAdapter()) return this.localAdapter().createReadTarget(input);
    const result = await this.request<MediaReadTarget>('/v1/read-targets', input);
    this.assertTargetUrl(result.url);
    this.assertExpiry(result.expiresAt, input.expiresAt);
    return result;
  }

  async createVersionedReadTarget(input: {
    storageKey: string;
    objectVersion: string;
    expiresAt: string;
  }): Promise<VersionedMediaReadTarget> {
    if (this.useLocalAdapter()) return this.localAdapter().createVersionedReadTarget(input);
    this.assertObjectVersion(input.objectVersion);
    const result = await this.request<VersionedMediaReadTarget>('/v1/read-targets', input);
    this.assertTargetUrl(result.url);
    this.assertExpiry(result.expiresAt, input.expiresAt);
    if (result.objectVersion !== input.objectVersion) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH',
      });
    }
    return result;
  }

  async deleteObjectVersion(input: { storageKey: string; objectVersion: string }): Promise<void> {
    if (this.useLocalAdapter()) return this.localAdapter().deleteObjectVersion(input);
    this.assertObjectVersion(input.objectVersion);
    const result = await this.request<{
      objectVersion: string;
      deleted: boolean;
      alreadyAbsent: boolean;
    }>('/v1/object-versions/delete', input);
    if (
      result.objectVersion !== input.objectVersion ||
      (result.deleted !== true && result.alreadyAbsent !== true)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_DELETE_UNCONFIRMED' });
    }
  }

  private assertObjectVersion(value: unknown): asserts value is string {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > 500 ||
      hasControlCharacters(value)
    ) {
      throw new ServiceUnavailableException({
        code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_REQUIRED',
      });
    }
  }

  private assertExpiry(actualValue: string, requestedValue: string): void {
    const actual = new Date(actualValue).getTime();
    const requested = new Date(requestedValue).getTime();
    if (
      !Number.isFinite(actual) ||
      !Number.isFinite(requested) ||
      actual <= Date.now() ||
      actual > requested + 5_000
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_EXPIRY' });
    }
  }

  private async request<T>(path: string, body: unknown): Promise<T> {
    const base = process.env.MEDIA_STORAGE_GATEWAY_URL;
    const key = process.env.MEDIA_STORAGE_GATEWAY_API_KEY;
    if (!base || !key)
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    let endpoint: URL;
    try {
      endpoint = new URL(path, base);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    }
    if (
      endpoint.protocol !== 'https:' &&
      !(process.env.NODE_ENV === 'test' && endpoint.hostname === '127.0.0.1')
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REQUIRES_HTTPS' });
    }
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_UNAVAILABLE' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REDIRECT_REJECTED' });
    }
    if (!response.ok)
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REQUEST_FAILED' });
    try {
      return (await response.json()) as T;
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
  }

  private assertTargetUrl(value: unknown): asserts value is string {
    if (typeof value !== 'string' || value.length > 4096) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
    try {
      const url = new URL(value);
      if (
        (url.protocol !== 'https:' &&
          !(process.env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) ||
        url.username ||
        url.password ||
        url.hash
      ) {
        throw new Error('invalid target URL');
      }
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
  }
}
