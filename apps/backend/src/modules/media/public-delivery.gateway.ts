import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';

export type PublicMediaVariantProfile = 'PUBLIC_THUMBNAIL' | 'PUBLIC_DISPLAY';
export interface PublicMediaReference {
  url: string;
  objectVersion: string;
}

@Injectable()
export class MediaPublicDeliveryGateway {
  constructor(@Optional() private readonly local?: LocalFilesystemStorageAdapter) {}

  private useLocalAdapter(): boolean {
    return process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() === 'local';
  }

  async createPublicReference(input: {
    mediaAssetId: string;
    profile: PublicMediaVariantProfile;
    storageKey: string;
    objectVersion: string;
  }): Promise<PublicMediaReference> {
    if (
      !input.storageKey.startsWith('private/derived/') ||
      !input.objectVersion.trim() ||
      input.objectVersion.length > 500
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_REQUEST' });
    }
    if (this.useLocalAdapter()) {
      if (!this.local)
        throw new ServiceUnavailableException({ code: 'MEDIA_LOCAL_STORAGE_NOT_AVAILABLE' });
      return this.local.createPublicReference(input);
    }
    const result = await this.request<unknown>('/v1/public-references', input);
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
    const value = result as Record<string, unknown>;
    if (
      value.objectVersion !== input.objectVersion ||
      typeof value.url !== 'string' ||
      value.url.length > 2048 ||
      /[\u0000-\u001f\u007f]/.test(value.url)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
    let url: URL;
    try {
      url = new URL(value.url);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
    return { url: url.toString(), objectVersion: input.objectVersion };
  }

  async invalidateMediaAsset(input: {
    mediaAssetId: string;
    objectVersions: string[];
    idempotencyKey: string;
  }): Promise<void> {
    if (
      !input.mediaAssetId ||
      !input.idempotencyKey ||
      input.objectVersions.length > 10 ||
      input.objectVersions.some((version) => !version.trim() || version.length > 500)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_REQUEST' });
    }
    // Local reads are checked against PostgreSQL on every request and are never cached.
    if (this.useLocalAdapter()) return;
    const result = await this.request<unknown>('/v1/cache-invalidations', input);
    if (
      !result ||
      typeof result !== 'object' ||
      Array.isArray(result) ||
      (result as Record<string, unknown>).accepted !== true
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
  }

  private async request<T>(path: string, body: unknown): Promise<T> {
    const base = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL;
    const key = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY;
    if (!base || !key)
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_NOT_CONFIGURED' });
    let endpoint: URL;
    try {
      endpoint = new URL(path, base);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_NOT_CONFIGURED' });
    }
    if (
      endpoint.protocol !== 'https:' &&
      !(process.env.NODE_ENV === 'test' && endpoint.hostname === '127.0.0.1')
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_REQUIRES_HTTPS' });
    }
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_UNAVAILABLE' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_REDIRECT_REJECTED' });
    }
    if (!response.ok)
      throw new ServiceUnavailableException({
        code: 'MEDIA_PUBLIC_DELIVERY_HTTP_' + response.status,
      });
    try {
      return (await response.json()) as T;
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' });
    }
  }
}
