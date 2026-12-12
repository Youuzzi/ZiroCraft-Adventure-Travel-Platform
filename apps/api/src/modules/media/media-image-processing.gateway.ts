import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export interface SafeImageVariant {
  profile: 'PUBLIC_THUMBNAIL' | 'PUBLIC_DISPLAY';
  storageKey: string;
  objectVersion: string;
  mimeType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
  checksumSha256: string;
  width: number;
  height: number;
}

export interface InspectedSafeImage {
  sourceObjectVersion: string;
  sourceChecksumSha256: string;
  detectedMimeType: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  totalPixels: number;
  exifStripped: true;
  orientationNormalized: true;
  variants: SafeImageVariant[];
}

/**
 * Provider-neutral byte inspection and derivative boundary.
 * The adapter must decode actual bytes, reject malformed/decompression-bomb
 * inputs, strip metadata, normalize orientation, and write immutable variants.
 * It never receives a client-supplied storage URL or chooses public visibility.
 */
@Injectable()
export class MediaImageProcessingGateway {
  async inspectAndCreateSafeVariants(input: {
    storageKey: string;
    objectVersion: string;
    expectedMimeType: string;
    expectedSizeBytes: number;
    expectedChecksumSha256: string;
  }): Promise<InspectedSafeImage> {
    if (!input.storageKey.startsWith('private/quarantine/')
      || !input.objectVersion.trim() || input.objectVersion.length > 500
      || !['image/jpeg', 'image/png'].includes(input.expectedMimeType)
      || !Number.isSafeInteger(input.expectedSizeBytes)
      || input.expectedSizeBytes < 1 || input.expectedSizeBytes > 10 * 1024 * 1024
      || !/^[a-f0-9]{64}$/i.test(input.expectedChecksumSha256)) {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_INVALID_REQUEST' });
    }

    const result = await this.request<unknown>('/v1/image-inspections', input);
    return this.validateResult(result, input);
  }

  private validateResult(
    value: unknown,
    input: {
      objectVersion: string;
      expectedMimeType: string;
      expectedChecksumSha256: string;
    },
  ): InspectedSafeImage {
    const invalid = () => new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' });
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
    const result = value as Record<string, unknown>;
    if (result.sourceObjectVersion !== input.objectVersion
      || result.sourceChecksumSha256 !== input.expectedChecksumSha256
      || result.detectedMimeType !== input.expectedMimeType
      || result.exifStripped !== true || result.orientationNormalized !== true
      || !Number.isSafeInteger(result.width) || !Number.isSafeInteger(result.height)
      || !Number.isSafeInteger(result.totalPixels)) throw invalid();

    const width = result.width as number;
    const height = result.height as number;
    const totalPixels = result.totalPixels as number;
    if (width < 1 || height < 1 || width > 12_000 || height > 12_000
      || totalPixels !== width * height || totalPixels > 40_000_000) throw invalid();

    if (!Array.isArray(result.variants) || result.variants.length !== 2) throw invalid();
    const profiles = new Set<string>();
    const variants: SafeImageVariant[] = [];
    for (const candidate of result.variants) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw invalid();
      const variant = candidate as Record<string, unknown>;
      if (!['PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY'].includes(String(variant.profile))
        || profiles.has(String(variant.profile))
        || typeof variant.storageKey !== 'string'
        || !variant.storageKey.startsWith('private/derived/')
        || typeof variant.objectVersion !== 'string'
        || !variant.objectVersion.trim() || variant.objectVersion.length > 500
        || !['image/jpeg', 'image/png'].includes(String(variant.mimeType))
        || !Number.isSafeInteger(variant.sizeBytes)
        || (variant.sizeBytes as number) < 1
        || (variant.sizeBytes as number) > 10 * 1024 * 1024
        || typeof variant.checksumSha256 !== 'string'
        || !/^[a-f0-9]{64}$/i.test(variant.checksumSha256)
        || !Number.isSafeInteger(variant.width) || !Number.isSafeInteger(variant.height)
        || (variant.width as number) < 1 || (variant.height as number) < 1
        || (variant.width as number) > 12_000 || (variant.height as number) > 12_000) {
        throw invalid();
      }
      profiles.add(String(variant.profile));
      variants.push(variant as unknown as SafeImageVariant);
    }
    if (!profiles.has('PUBLIC_THUMBNAIL') || !profiles.has('PUBLIC_DISPLAY')) throw invalid();

    return {
      sourceObjectVersion: input.objectVersion,
      sourceChecksumSha256: input.expectedChecksumSha256,
      detectedMimeType: input.expectedMimeType as 'image/jpeg' | 'image/png',
      width, height, totalPixels, exifStripped: true, orientationNormalized: true, variants,
    };
  }

  private async request<T>(path: string, body: unknown): Promise<T> {
    const base = process.env.MEDIA_IMAGE_PROCESSING_GATEWAY_URL;
    const key = process.env.MEDIA_IMAGE_PROCESSING_GATEWAY_API_KEY;
    if (!base || !key) throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_NOT_CONFIGURED' });
    let endpoint: URL;
    try {
      endpoint = new URL(path, base);
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_NOT_CONFIGURED' });
    }
    if (endpoint.protocol !== 'https:'
      && !(process.env.NODE_ENV === 'test' && endpoint.hostname === '127.0.0.1')) {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_REQUIRES_HTTPS' });
    }
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_UNAVAILABLE' });
    }
    if (response.status >= 300 && response.status < 400) {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_REDIRECT_REJECTED' });
    }
    if (!response.ok) throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_HTTP_' + response.status });
    try {
      return await response.json() as T;
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' });
    }
  }
}
