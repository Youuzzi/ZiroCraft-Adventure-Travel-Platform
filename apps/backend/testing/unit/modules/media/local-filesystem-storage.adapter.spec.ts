import { mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { NotFoundException } from '@nestjs/common';
import { MediaPublicDeliveryController } from '../../../../src/modules/media/media-public-delivery.controller.js';
import { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalFilesystemStorageAdapter } from '../../../../src/modules/media/local-filesystem-storage.adapter.js';

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);

describe('LocalFilesystemStorageAdapter', () => {
  let root: string;
  let adapter: LocalFilesystemStorageAdapter;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'zirocraft-media-'));
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    vi.stubEnv('MEDIA_STORAGE_ROOT', root);
    vi.stubEnv('MEDIA_STORAGE_SIGNING_KEY', 'local-test-signing-key-with-at-least-32-bytes');
    vi.stubEnv('MEDIA_STORAGE_PUBLIC_BASE_URL', 'http://127.0.0.1:8080/api/v1');
    adapter = new LocalFilesystemStorageAdapter();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  });

  async function targetFor(bytes = png) {
    return adapter.createUploadTarget({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      mimeType: 'image/png',
      sizeBytes: bytes.length,
      checksumSha256: createHash('sha256').update(bytes).digest('hex'),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
  }

  it('creates a public URL only for the exact existing derived version', async () => {
    const derived = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const storageKey = 'private/derived/asset-1/display.png';
    const version = (await adapter.writeDerivedObject({ storageKey, body: derived })).objectVersion;
    const reference = await adapter.createPublicReference({
      mediaAssetId: '11111111-1111-4111-8111-111111111111',
      profile: 'PUBLIC_DISPLAY',
      storageKey,
      objectVersion: version,
    });
    expect(reference.url).toContain(
      '/api/v1/public/media/11111111-1111-4111-8111-111111111111/PUBLIC_DISPLAY/' + version,
    );
    await expect(
      adapter.createPublicReference({
        mediaAssetId: '11111111-1111-4111-8111-111111111111',
        profile: 'PUBLIC_DISPLAY',
        storageKey,
        objectVersion: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH' },
    });
  });

  it('stores a signed upload capability as a create-only immutable object and verifies its exact version', async () => {
    const target = await targetFor();
    expect(target.method).toBe('PUT');
    expect(target.url).toContain('/api/v1/internal/media-storage/uploads');
    const token = target.headers['x-media-upload-capability']!;

    await adapter.upload(token, Readable.from([png]), 'image/png', String(png.length));
    const verified = await adapter.verifyUploadedObject({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      expectedSizeBytes: png.length,
      expectedMimeType: 'image/png',
      expectedChecksumSha256: createHash('sha256').update(png).digest('hex'),
    });

    expect(verified.objectVersion).toBe(verified.checksumSha256);
    expect(verified.sizeBytes).toBe(png.length);
    expect(verified.mimeType).toBe('image/png');
  });

  it('rejects a replayed create-only upload capability', async () => {
    const target = await targetFor();
    const token = target.headers['x-media-upload-capability']!;
    await adapter.upload(token, Readable.from([png]), 'image/png', String(png.length));

    await expect(
      adapter.upload(token, Readable.from([png]), 'image/png', String(png.length)),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_LOCAL_UPLOAD_ALREADY_EXISTS' } });
  });

  it('rejects content whose bytes do not match the signed size and checksum', async () => {
    const target = await targetFor();
    const token = target.headers['x-media-upload-capability']!;
    await expect(
      adapter.upload(token, Readable.from([Buffer.from('not an image')]), 'image/png', '12'),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_LOCAL_UPLOAD_VERIFICATION_FAILED' } });
  });

  it('writes derived PNG objects create-only and treats an identical retry as idempotent', async () => {
    const derived = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 9, 8, 7, 6]);
    const key = 'private/derived/asset-1/public_thumbnail-test.png';
    const first = await adapter.writeDerivedObject({ storageKey: key, body: derived });
    const retry = await adapter.writeDerivedObject({ storageKey: key, body: derived });
    expect(retry).toEqual(first);
    await expect(
      adapter.writeDerivedObject({
        storageKey: key,
        body: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1]),
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_DERIVED_OBJECT_VERIFICATION_FAILED' },
    });
  });

  it('streams the exact pinned quarantine object for local malware scanning', async () => {
    const target = await targetFor();
    await adapter.upload(
      target.headers['x-media-upload-capability']!,
      Readable.from([png]),
      'image/png',
      String(png.length),
    );
    const version = createHash('sha256').update(png).digest('hex');
    const result = await adapter.streamQuarantinedObject({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      objectVersion: version,
      maxSizeBytes: 1024,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of result.body) chunks.push(Buffer.from(chunk));
    expect(result).toMatchObject({
      mimeType: 'image/png',
      sizeBytes: png.length,
      checksumSha256: version,
    });
    expect(Buffer.concat(chunks)).toEqual(png);
  });

  it('rejects a quarantine stream when the requested object version does not match', async () => {
    const target = await targetFor();
    await adapter.upload(
      target.headers['x-media-upload-capability']!,
      Readable.from([png]),
      'image/png',
      String(png.length),
    );
    await expect(
      adapter.streamQuarantinedObject({
        storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
        objectVersion: 'not-the-pinned-version',
        maxSizeBytes: 1024,
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERSION_MISMATCH' },
    });
  });

  it('serves a short-lived read capability only for the pinned version and deletes only that version', async () => {
    const target = await targetFor();
    const uploadToken = target.headers['x-media-upload-capability']!;
    await adapter.upload(uploadToken, Readable.from([png]), 'image/png', String(png.length));
    const version = (
      await adapter.verifyUploadedObject({
        storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
        expectedSizeBytes: png.length,
        expectedMimeType: 'image/png',
        expectedChecksumSha256: createHash('sha256').update(png).digest('hex'),
      })
    ).objectVersion;

    const readTarget = await adapter.createVersionedReadTarget({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      objectVersion: version,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    const readToken = new URL(readTarget.url).pathname.split('/').at(-1)!;
    const read = await adapter.readWithToken(readToken);
    const chunks: Buffer[] = [];
    for await (const chunk of read.body) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(png);

    await adapter.deleteObjectVersion({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      objectVersion: version,
    });
    await expect(
      adapter.verifyObjectAbsent({
        storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      }),
    ).resolves.toBeUndefined();
  });

  it('rejects a read capability after its object version changes', async () => {
    const target = await targetFor();
    const token = target.headers['x-media-upload-capability']!;
    await adapter.upload(token, Readable.from([png]), 'image/png', String(png.length));
    const readTarget = await adapter.createReadTarget({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    const readToken = new URL(readTarget.url).pathname.split('/').at(-1)!;
    await adapter.deleteObjectVersion({
      storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
      objectVersion: (
        await adapter.verifyUploadedObject({
          storageKey: 'private/quarantine/cms_content/11111111-1111-4111-8111-111111111111',
          expectedSizeBytes: png.length,
          expectedMimeType: 'image/png',
          expectedChecksumSha256: createHash('sha256').update(png).digest('hex'),
        })
      ).objectVersion,
    });
    await expect(adapter.readWithToken(readToken)).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED' },
    });
  });

  it('serves the pinned local public variant, revokes the old URL after unpublish, and deletes only that version', async () => {
    const assetId = '11111111-1111-4111-8111-111111111111';
    const storageKey = 'private/derived/' + assetId + '/display.png';
    const derived = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const stored = await adapter.writeDerivedObject({ storageKey, body: derived });
    const reference = await adapter.createPublicReference({
      mediaAssetId: assetId,
      profile: 'PUBLIC_DISPLAY',
      storageKey,
      objectVersion: stored.objectVersion,
    });
    const route = new URL(reference.url).pathname.split('/');
    let published = true;
    const delivery = {
      resolvePublishedMediaObject: vi.fn(async () => {
        if (!published) throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
        return { storageKey, objectVersion: stored.objectVersion };
      }),
    };
    const controller = new MediaPublicDeliveryController(
      delivery as never,
      new MediaStorageGateway(adapter),
    );

    const response = await controller.read(assetId, route.at(-2)!, route.at(-1)!);
    const chunks: Buffer[] = [];
    for await (const chunk of response.getStream()) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(derived);

    published = false;
    await expect(controller.read(assetId, route.at(-2)!, route.at(-1)!)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(delivery.resolvePublishedMediaObject).toHaveBeenCalledTimes(2);

    await adapter.deleteObjectVersion({ storageKey, objectVersion: stored.objectVersion });
    await expect(
      adapter.streamVersionedObject({
        storageKey,
        objectVersion: stored.objectVersion,
        maxSizeBytes: 1024,
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED' },
    });
  });
});
