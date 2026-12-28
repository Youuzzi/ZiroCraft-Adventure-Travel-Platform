import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ClamAvDaemonClient } from './clamav-daemon.client.js';
import { MediaStorageGateway } from './media-storage.gateway.js';

export type MediaScanStatus = 'CLEAN' | 'REJECTED' | 'QUARANTINED';

export interface MediaScanResult {
  status: MediaScanStatus;
  engine: string;
  engineVersion: string;
  resultCode: string;
}

export interface MediaScannerConfiguration {
  endpoint: URL;
  apiKey: string;
}

export function mediaScannerConfiguration(): MediaScannerConfiguration | null {
  if (process.env.MEDIA_SCANNER_ADAPTER?.trim().toLowerCase() === 'clamav') return null;
  const rawUrl = process.env.MEDIA_SCANNER_GATEWAY_URL?.trim();
  const apiKey = process.env.MEDIA_SCANNER_GATEWAY_API_KEY?.trim();
  if (!rawUrl && !apiKey) return null;
  if (!rawUrl || !apiKey)
    throw new Error('Media scanner gateway URL and API key must be configured together');
  const endpoint = new URL(rawUrl);
  if (
    (endpoint.protocol !== 'https:' && process.env.NODE_ENV === 'production') ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash
  ) {
    throw new Error('Media scanner endpoint must be credential-free HTTPS in production');
  }
  return { endpoint, apiKey };
}

export function mediaScannerIsConfigured(): boolean {
  const adapter = process.env.MEDIA_SCANNER_ADAPTER?.trim().toLowerCase();
  if (adapter === 'clamav') {
    if (process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() !== 'local') {
      throw new Error('ClamAV scanner requires MEDIA_STORAGE_ADAPTER=local');
    }
    if (process.env.MEDIA_SCANNER_GATEWAY_URL || process.env.MEDIA_SCANNER_GATEWAY_API_KEY) {
      throw new Error('Configure either the ClamAV scanner or the HTTP scanner gateway, not both');
    }
    return true;
  }
  if (adapter && adapter !== 'http') throw new Error('Unsupported MEDIA_SCANNER_ADAPTER');
  return mediaScannerConfiguration() !== null;
}

function isBoundedText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

@Injectable()
export class MediaScannerGateway {
  constructor(
    @Optional() private readonly storage?: MediaStorageGateway,
    @Optional() private readonly clamav?: ClamAvDaemonClient,
  ) {}

  async scanObject(input: {
    storageKey: string;
    objectVersion: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
  }): Promise<MediaScanResult> {
    if (
      !isBoundedText(input.storageKey, 1024) ||
      !isBoundedText(input.objectVersion, 500) ||
      !isBoundedText(input.mimeType, 160) ||
      !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(input.mimeType) ||
      !Number.isSafeInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > 10 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/i.test(input.checksumSha256)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_INVALID_REQUEST' });
    }

    if (process.env.MEDIA_SCANNER_ADAPTER?.trim().toLowerCase() === 'clamav') {
      if (
        process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() !== 'local' ||
        !input.storageKey.startsWith('private/quarantine/') ||
        (input.mimeType !== 'image/jpeg' && input.mimeType !== 'image/png') ||
        !this.storage ||
        !this.clamav
      ) {
        throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_NOT_CONFIGURED' });
      }
      const source = await this.storage.streamQuarantinedObject({
        storageKey: input.storageKey,
        objectVersion: input.objectVersion,
        maxSizeBytes: input.sizeBytes,
      });
      if (
        source.sizeBytes !== input.sizeBytes ||
        source.checksumSha256 !== input.checksumSha256 ||
        source.mimeType !== input.mimeType
      ) {
        source.body.destroy();
        throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_RESULT_MISMATCH' });
      }
      const engineVersion = await this.clamav.version();
      const status = await this.clamav.scan(source.body, input.sizeBytes);
      return {
        status,
        engine: 'ClamAV',
        engineVersion,
        resultCode: status === 'CLEAN' ? 'NO_THREATS' : 'SIGNATURE_DETECTED',
      };
    }

    const configuration = mediaScannerConfiguration();
    if (!configuration)
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_NOT_CONFIGURED' });
    const endpoint = new URL('v1/scans', configuration.endpoint.toString().replace(/\/?$/, '/'));
    const idempotencyKey = createHash('sha256')
      .update(input.storageKey + ':' + input.objectVersion, 'utf8')
      .digest('hex');
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          authorization: 'Bearer ' + configuration.apiKey,
          'content-type': 'application/json',
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_UNAVAILABLE' });
    }
    if (!response.ok)
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_HTTP_' + response.status });
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_INVALID_RESPONSE' });
    }
    if (!result || typeof result !== 'object') {
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_INVALID_RESPONSE' });
    }
    const value = result as Record<string, unknown>;
    if (
      value.objectVersion !== input.objectVersion ||
      !['CLEAN', 'REJECTED', 'QUARANTINED'].includes(String(value.status)) ||
      !isBoundedText(value.engine, 120) ||
      !isBoundedText(value.engineVersion, 120) ||
      !isBoundedText(value.resultCode, 80)
    ) {
      throw new ServiceUnavailableException({ code: 'MEDIA_SCANNER_RESULT_MISMATCH' });
    }
    return {
      status: value.status as MediaScanStatus,
      engine: value.engine,
      engineVersion: value.engineVersion,
      resultCode: value.resultCode,
    };
  }
}
