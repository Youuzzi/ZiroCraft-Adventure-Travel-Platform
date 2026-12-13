import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { MediaLibraryService } from './media-library.service.js';

const row = {
  id: '11111111-1111-4111-8111-111111111111',
  original_filename: 'photo.png',
  mime_type: 'image/png',
  size_bytes: 128n,
  purpose: 'CMS_CONTENT',
  visibility: 'PRIVATE',
  scan_status: 'PENDING_SCAN',
  public_delivery_blocked_at: null,
  storage_deleted_at: null,
  created_at: new Date('2026-12-13T10:00:00.000Z'),
  updated_at: new Date('2026-12-13T10:01:00.000Z'),
};

describe('MediaLibraryService', () => {
  it('lists only CMS metadata and never returns storage locator fields', async () => {
    const query = vi.fn(async (sql: string) => sql.includes('COUNT(*)') ? [{ total: 1n }] : [row]);
    const service = new MediaLibraryService({ $queryRawUnsafe: query } as unknown as PrismaService);

    await expect(service.listCmsMedia({ page: '2', pageSize: '10', scanStatus: 'pending_scan' })).resolves.toEqual({
      page: 2,
      pageSize: 10,
      total: 1,
      items: [{
        mediaAssetId: row.id,
        originalFilename: row.original_filename,
        mimeType: row.mime_type,
        sizeBytes: 128,
        purpose: 'CMS_CONTENT',
        visibility: 'PRIVATE',
        scanStatus: 'PENDING_SCAN',
        publicDeliveryBlocked: false,
        deleted: false,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      }],
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[0]).toContain('purpose = $1');
    expect(query.mock.calls[1]?.[0]).toContain('purpose = $1');
    expect(query.mock.calls[1]?.[0]).not.toContain('storage_key');
  });

  it('scopes Catalog detail reads to CATALOG_CONTENT', async () => {
    const query = vi.fn(async (sql: string, ...values: unknown[]) => { void sql; void values; return []; });
    const service = new MediaLibraryService({ $queryRawUnsafe: query } as unknown as PrismaService);

    await expect(service.getCatalogMedia(row.id)).rejects.toMatchObject({
      response: { code: 'MEDIA_ASSET_NOT_FOUND' },
    });
    expect(query.mock.calls[0]?.[0]).toContain('purpose = $2');
    expect(query.mock.calls[0]?.[1]).toBe(row.id);
    expect(query.mock.calls[0]?.[2]).toBe('CATALOG_CONTENT');
  });

  it('rejects unsupported scan-status and visibility filters', async () => {
    const query = vi.fn();
    const service = new MediaLibraryService({ $queryRawUnsafe: query } as unknown as PrismaService);

    await expect(service.listCmsMedia({ scanStatus: 'UNKNOWN' })).rejects.toMatchObject({
      response: { code: 'MEDIA_SCAN_STATUS_FILTER_INVALID' },
    });
    await expect(service.listCatalogMedia({ visibility: 'RESTRICTED' })).rejects.toMatchObject({
      response: { code: 'MEDIA_VISIBILITY_FILTER_INVALID' },
    });
    expect(query).not.toHaveBeenCalled();
  });
});
