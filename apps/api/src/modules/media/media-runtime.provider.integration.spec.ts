import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MediaStorageGateway } from './media-storage.gateway.js';
import { MediaScannerGateway } from './media-scanner.gateway.js';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';

const sourceVersion = 'provider-source-version-001';
const thumbnailVersion = 'provider-thumbnail-version-001';
const displayVersion = 'provider-display-version-001';
const sourceChecksum = 'a'.repeat(64);
const thumbnailChecksum = 'b'.repeat(64);
const displayChecksum = 'c'.repeat(64);
const mediaAssetId = '11111111-1111-4111-8111-111111111111';
const storageKey = 'private/quarantine/cms_content/' + mediaAssetId;
const displayKey = 'private/derived/' + mediaAssetId + '/display';
const expiresAt = new Date(Date.now() + 60_000).toISOString();

describe('Media Runtime provider contract integration', () => {
  let server: Server;
  let baseUrl: string;
  let requests: Array<{ path: string; authorization: string | undefined; body: Record<string, unknown> }>;
  let scanVersionMismatch = false;
  let variantVersionMismatch = false;

  beforeAll(async () => {
    requests = [];
    server = createServer((request, response) => {
      void (async () => {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk));
        const rawBody = Buffer.concat(chunks).toString('utf8');
        const body = rawBody ? JSON.parse(rawBody) as Record<string, unknown> : {};
        const path = request.url ?? '';
        requests.push({ path, authorization: request.headers.authorization, body });
        response.setHeader('content-type', 'application/json');

        if (path === '/v1/upload-targets') {
          response.end(JSON.stringify({
            method: 'PUT', url: 'https://storage.example.test/upload/opaque-capability',
            headers: { 'content-type': 'image/png' },
            expiresAt: body.expiresAt,
          }));
          return;
        }
        if (path === '/v1/objects/verify-upload') {
          response.end(JSON.stringify({
            objectVersion: sourceVersion, sizeBytes: 128, mimeType: 'image/png',
            checksumSha256: sourceChecksum,
          }));
          return;
        }
        if (path === '/v1/scans') {
          response.end(JSON.stringify({
            objectVersion: scanVersionMismatch ? 'different-source-version' : body.objectVersion,
            status: 'CLEAN', engine: 'integration-scanner', engineVersion: '1.0.0',
            resultCode: 'NO_THREATS',
          }));
          return;
        }
        if (path === '/v1/image-inspections') {
          response.end(JSON.stringify({
            sourceObjectVersion: variantVersionMismatch ? 'different-source-version' : body.objectVersion,
            sourceChecksumSha256: body.expectedChecksumSha256,
            detectedMimeType: 'image/png',
            width: 1200, height: 800, totalPixels: 960_000,
            exifStripped: true, orientationNormalized: true,
            variants: [
              { profile: 'PUBLIC_THUMBNAIL', storageKey: 'private/derived/' + mediaAssetId + '/thumbnail',
                objectVersion: thumbnailVersion, mimeType: 'image/png', sizeBytes: 12_000,
                checksumSha256: thumbnailChecksum, width: 480, height: 320 },
              { profile: 'PUBLIC_DISPLAY', storageKey: displayKey,
                objectVersion: displayVersion, mimeType: 'image/png', sizeBytes: 48_000,
                checksumSha256: displayChecksum, width: 1200, height: 800 },
            ],
          }));
          return;
        }
        if (path === '/v1/public-references') {
          response.end(JSON.stringify({
            url: 'https://cdn.example.test/media/opaque-display',
            objectVersion: body.objectVersion,
          }));
          return;
        }
        if (path === '/v1/object-versions/read') {
          response.statusCode = 200;
          response.setHeader('content-type', 'image/png');
          response.setHeader('content-length', '4');
          response.end(Buffer.from([137, 80, 78, 71]));
          return;
        }
        response.statusCode = 404;
        response.end(JSON.stringify({ error: 'not found' }));
      })().catch(() => {
        response.statusCode = 500;
        response.end();
      });
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('MEDIA_PROVIDER_TEST_SERVER_ADDRESS_UNAVAILABLE');
    baseUrl = 'http://127.0.0.1:' + address.port + '/';
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    scanVersionMismatch = false;
    variantVersionMismatch = false;
    requests.length = 0;
  });

  function configureGateways() {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MEDIA_STORAGE_GATEWAY_URL', baseUrl);
    vi.stubEnv('MEDIA_STORAGE_GATEWAY_API_KEY', 'integration-storage-key');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', baseUrl);
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'integration-scanner-key');
    vi.stubEnv('MEDIA_IMAGE_PROCESSING_GATEWAY_URL', baseUrl);
    vi.stubEnv('MEDIA_IMAGE_PROCESSING_GATEWAY_API_KEY', 'integration-image-key');
    vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_URL', baseUrl);
    vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY', 'integration-delivery-key');
  }

  it('carries one exact immutable object version from upload verification through scan, safe variants and public delivery', async () => {
    configureGateways();
    const storage = new MediaStorageGateway();
    const scanner = new MediaScannerGateway();
    const imageProcessor = new MediaImageProcessingGateway();
    const delivery = new MediaPublicDeliveryGateway();

    const upload = await storage.createUploadTarget({
      storageKey, mimeType: 'image/png', sizeBytes: 128,
      checksumSha256: sourceChecksum, expiresAt,
    });
    expect(upload.method).toBe('PUT');
    expect(upload.url).toBe('https://storage.example.test/upload/opaque-capability');

    const verified = await storage.verifyUploadedObject({
      storageKey, expectedSizeBytes: 128, expectedMimeType: 'image/png',
      expectedChecksumSha256: sourceChecksum,
    });
    expect(verified.objectVersion).toBe(sourceVersion);

    const scan = await scanner.scanObject({
      storageKey, objectVersion: verified.objectVersion, mimeType: verified.mimeType,
      sizeBytes: verified.sizeBytes, checksumSha256: verified.checksumSha256,
    });
    expect(scan.status).toBe('CLEAN');

    const inspected = await imageProcessor.inspectAndCreateSafeVariants({
      storageKey, objectVersion: verified.objectVersion, expectedMimeType: verified.mimeType,
      expectedSizeBytes: verified.sizeBytes, expectedChecksumSha256: verified.checksumSha256,
    });
    expect(inspected.variants.map(variant => variant.profile).sort())
      .toEqual(['PUBLIC_DISPLAY', 'PUBLIC_THUMBNAIL']);
    const display = inspected.variants.find(variant => variant.profile === 'PUBLIC_DISPLAY');
    expect(display).toBeDefined();

    const publicReference = await delivery.createPublicReference({
      mediaAssetId, profile: 'PUBLIC_DISPLAY', storageKey: display!.storageKey,
      objectVersion: display!.objectVersion,
    });
    expect(publicReference).toEqual({
      url: 'https://cdn.example.test/media/opaque-display',
      objectVersion: displayVersion,
    });

    const streamed = await storage.streamVersionedObject({
      storageKey: displayKey, objectVersion: displayVersion, maxSizeBytes: 1024,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of streamed.body) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(Buffer.from([137, 80, 78, 71]));

    expect(requests.map(request => request.path)).toEqual([
      '/v1/upload-targets',
      '/v1/objects/verify-upload',
      '/v1/scans',
      '/v1/image-inspections',
      '/v1/public-references',
      '/v1/object-versions/read',
    ]);
    expect(requests.every(request => request.authorization?.startsWith('Bearer integration-'))).toBe(true);
    expect(requests.find(request => request.path === '/v1/scans')?.body.objectVersion).toBe(sourceVersion);
    expect(requests.find(request => request.path === '/v1/image-inspections')?.body.objectVersion).toBe(sourceVersion);
    expect(requests.find(request => request.path === '/v1/public-references')?.body.objectVersion).toBe(displayVersion);
    expect(requests.find(request => request.path === '/v1/object-versions/read')?.body.objectVersion).toBe(displayVersion);
  });

  it('fails closed when the scanner responds for a different source version', async () => {
    configureGateways();
    scanVersionMismatch = true;
    await expect(new MediaScannerGateway().scanObject({
      storageKey, objectVersion: sourceVersion, mimeType: 'image/png',
      sizeBytes: 128, checksumSha256: sourceChecksum,
    })).rejects.toMatchObject({ response: { code: 'MEDIA_SCANNER_RESULT_MISMATCH' } });
  });

  it('fails closed when the image processor returns variants for a different source version', async () => {
    configureGateways();
    variantVersionMismatch = true;
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants({
      storageKey, objectVersion: sourceVersion, expectedMimeType: 'image/png',
      expectedSizeBytes: 128, expectedChecksumSha256: sourceChecksum,
    })).rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' } });
  });
});
