import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

type MediaPurpose = 'CMS_CONTENT' | 'CATALOG_CONTENT';
interface MediaLibraryRow {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: bigint;
  purpose: string;
  visibility: string;
  scan_status: string;
  public_delivery_blocked_at: Date | null;
  storage_deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface MediaLibraryQuery {
  page?: string | undefined;
  pageSize?: string | undefined;
  scanStatus?: string | undefined;
  visibility?: string | undefined;
}

@Injectable()
export class MediaLibraryService {
  constructor(private readonly prisma: PrismaService) {}

  listCmsMedia(query: MediaLibraryQuery) {
    return this.list('CMS_CONTENT', query);
  }

  listCatalogMedia(query: MediaLibraryQuery) {
    return this.list('CATALOG_CONTENT', query);
  }

  getCmsMedia(mediaAssetId: string) {
    return this.get('CMS_CONTENT', mediaAssetId);
  }

  getCatalogMedia(mediaAssetId: string) {
    return this.get('CATALOG_CONTENT', mediaAssetId);
  }

  private async list(purpose: MediaPurpose, query: MediaLibraryQuery) {
    const page = this.parseInteger(query.page, 1, 1, 100_000, 'MEDIA_PAGE_INVALID');
    const pageSize = this.parseInteger(query.pageSize, 50, 1, 100, 'MEDIA_PAGE_SIZE_INVALID');
    const filters = ['purpose = $1'];
    const values: unknown[] = [purpose];

    if (query.scanStatus !== undefined && query.scanStatus !== '') {
      const scanStatus = query.scanStatus.trim().toUpperCase();
      if (!['PENDING_SCAN', 'CLEAN', 'REJECTED', 'QUARANTINED'].includes(scanStatus)) {
        throw new BadRequestException({ code: 'MEDIA_SCAN_STATUS_FILTER_INVALID' });
      }
      values.push(scanStatus);
      filters.push(`scan_status = $${values.length}`);
    }
    if (query.visibility !== undefined && query.visibility !== '') {
      const visibility = query.visibility.trim().toUpperCase();
      if (!['PRIVATE', 'PUBLIC'].includes(visibility)) {
        throw new BadRequestException({ code: 'MEDIA_VISIBILITY_FILTER_INVALID' });
      }
      values.push(visibility);
      filters.push(`visibility = $${values.length}`);
    }

    const where = filters.join(' AND ');
    const totals = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total FROM media_assets WHERE ${where}`,
      ...values,
    );
    const total = Number(totals[0]?.total ?? 0n);
    const offset = (page - 1) * pageSize;
    const rows = await this.prisma.$queryRawUnsafe<MediaLibraryRow[]>(
      `SELECT id, original_filename, mime_type, size_bytes, purpose, visibility, scan_status,
              public_delivery_blocked_at, storage_deleted_at, created_at, updated_at
       FROM media_assets
       WHERE ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      ...values, pageSize, offset,
    );

    return {
      page,
      pageSize,
      total,
      items: rows.map(row => this.toSafeMetadata(row)),
    };
  }

  private async get(purpose: MediaPurpose, mediaAssetId: string) {
    const rows = await this.prisma.$queryRawUnsafe<MediaLibraryRow[]>(
      `SELECT id, original_filename, mime_type, size_bytes, purpose, visibility, scan_status,
              public_delivery_blocked_at, storage_deleted_at, created_at, updated_at
       FROM media_assets
       WHERE id = $1::uuid AND purpose = $2`,
      mediaAssetId, purpose,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'MEDIA_ASSET_NOT_FOUND' });
    return this.toSafeMetadata(rows[0]);
  }

  private toSafeMetadata(row: MediaLibraryRow) {
    return {
      mediaAssetId: row.id,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes),
      purpose: row.purpose,
      visibility: row.visibility,
      scanStatus: row.scan_status,
      publicDeliveryBlocked: row.public_delivery_blocked_at !== null,
      deleted: row.storage_deleted_at !== null,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private parseInteger(
    value: string | undefined, fallback: number, minimum: number, maximum: number, code: string,
  ): number {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
      throw new BadRequestException({ code });
    }
    return parsed;
  }
}
