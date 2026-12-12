import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export interface MediaUploadTarget {
  url: string;
  headers: Record<string, string>;
  expiresAt: string;
}

export interface MediaReadTarget {
  url: string;
  expiresAt: string;
}

/**
 * Provider-neutral boundary to the private object-storage gateway.
 * Domain modules own authorization and MediaAsset lifecycle; this adapter
 * only brokers short-lived, opaque storage capabilities.
 */
@Injectable()
export class MediaStorageGateway {
  async createUploadTarget(input: {
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    expiresAt: string;
  }): Promise<MediaUploadTarget> {
    const result = await this.request<MediaUploadTarget>('/v1/upload-targets', input);
    this.assertTargetUrl(result.url);
    this.assertExpiry(result.expiresAt, input.expiresAt);
    if (!result.headers || typeof result.headers !== 'object' || Array.isArray(result.headers)) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
    for (const [name, value] of Object.entries(result.headers)) {
      if (!/^(content-type|content-md5|x-amz-[a-z0-9-]+|x-goog-[a-z0-9-]+|x-storage-[a-z0-9-]+)$/i.test(name)
        || typeof value !== 'string' || value.length > 2000) {
        throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
      }
    }
    return result;
  }

  async createReadTarget(input: { storageKey: string; expiresAt: string }): Promise<MediaReadTarget> {
    const result = await this.request<MediaReadTarget>('/v1/read-targets', input);
    this.assertTargetUrl(result.url);
    this.assertExpiry(result.expiresAt, input.expiresAt);
    return result;
  }

  private assertExpiry(actualValue: string, requestedValue: string): void {
    const actual = new Date(actualValue).getTime();
    const requested = new Date(requestedValue).getTime();
    if (!Number.isFinite(actual) || !Number.isFinite(requested)
      || actual <= Date.now() || actual > requested + 5_000) {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_EXPIRY' });
    }
  }

  private async request<T>(path: string, body: unknown): Promise<T> {
    const base = process.env.MEDIA_STORAGE_GATEWAY_URL;
    const key = process.env.MEDIA_STORAGE_GATEWAY_API_KEY;
    if (!base || !key) throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    let endpoint: URL;
    try {
      endpoint = new URL(path, base);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_NOT_CONFIGURED' });
    }
    if (endpoint.protocol !== 'https:' && !(process.env.NODE_ENV === 'test' && endpoint.hostname === '127.0.0.1')) {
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
    if (!response.ok) throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_REQUEST_FAILED' });
    try {
      return await response.json() as T;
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
      if (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'test' && url.hostname === '127.0.0.1')) {
        throw new Error('invalid protocol');
      }
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' });
    }
  }
}
