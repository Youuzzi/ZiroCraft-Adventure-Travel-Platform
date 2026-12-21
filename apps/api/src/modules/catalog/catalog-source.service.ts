import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import type { CreateDestinationDto, CreateExperienceCategoryDto, UpdateDestinationDto, UpdateExperienceCategoryDto } from './dto/catalog-source.dto.js';

type CatalogRow = {
  id: string; slug: string; name: string; description: string | null;
  region?: string | null; status: string; created_at: string; updated_at: string;
};
type CatalogExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;

@Injectable()
export class CatalogSourceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revisions: TravelProductRevisionCoordinator,
  ) {}

  async listDestinations(query: { status?: string; search?: string; page?: string; pageSize?: string }) {
    const { page, pageSize } = this.pagination(query.page, query.pageSize);
    const status = this.statusFilter(query.status);
    const search = this.searchFilter(query.search);
    const where = "($1::text IS NULL OR status=$1) AND ($2::text IS NULL OR slug ILIKE '%' || $2 || '%' OR name ILIKE '%' || $2 || '%' OR COALESCE(region,'') ILIKE '%' || $2 || '%')";
    const rows = await this.prisma.$queryRawUnsafe<CatalogRow[]>(`SELECT id,slug,name,description,region,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM destinations WHERE ${where} ORDER BY name,id LIMIT $3 OFFSET $4`, status, search, pageSize, (page - 1) * pageSize);
    const count = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(`SELECT count(*)::bigint AS total FROM destinations WHERE ${where}`, status, search);
    return { items: rows.map(row => this.destinationProjection(row)), page, pageSize, total: Number(count[0]?.total ?? 0) };
  }

  async listExperienceCategories(query: { status?: string; search?: string; page?: string; pageSize?: string }) {
    const { page, pageSize } = this.pagination(query.page, query.pageSize);
    const status = this.statusFilter(query.status);
    const search = this.searchFilter(query.search);
    const where = "($1::text IS NULL OR status=$1) AND ($2::text IS NULL OR slug ILIKE '%' || $2 || '%' OR name ILIKE '%' || $2 || '%')";
    const rows = await this.prisma.$queryRawUnsafe<CatalogRow[]>(`SELECT id,slug,name,description,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM experience_categories WHERE ${where} ORDER BY name,id LIMIT $3 OFFSET $4`, status, search, pageSize, (page - 1) * pageSize);
    const count = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(`SELECT count(*)::bigint AS total FROM experience_categories WHERE ${where}`, status, search);
    return { items: rows.map(row => this.categoryProjection(row)), page, pageSize, total: Number(count[0]?.total ?? 0) };
  }

  async createDestination(input: CreateDestinationDto, actor: string, key: string, ctx: AuditRequestContext) {
    return this.createSource('destinations', 'DESTINATION', { slug: this.slug(input.slug), name: this.requiredText(input.name), description: this.optionalText(input.description), region: this.optionalText(input.region) }, actor, key, ctx);
  }

  async createExperienceCategory(input: CreateExperienceCategoryDto, actor: string, key: string, ctx: AuditRequestContext) {
    return this.createSource('experience_categories', 'EXPERIENCE_CATEGORY', { slug: this.slug(input.slug), name: this.requiredText(input.name), description: this.optionalText(input.description) }, actor, key, ctx);
  }

  async updateDestination(id: string, input: UpdateDestinationDto, actor: string, ctx: AuditRequestContext) {
    if (!this.updateFields(input, ['slug', 'name', 'description', 'region', 'status']).length) throw new BadRequestException({ code: 'CATALOG_UPDATE_EMPTY' });
    const rows = await this.prisma.$queryRawUnsafe<CatalogRow[]>("SELECT id,slug,name,description,region,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM destinations WHERE id=$1::uuid", id);
    if (!rows[0]) throw new NotFoundException({ code: 'CATALOG_DESTINATION_NOT_FOUND' });
    const row = rows[0];
    return this.updateSource('destinations', 'DESTINATION', id, input.expectedUpdatedAt, {
      slug: input.slug === undefined ? row.slug : this.slug(input.slug),
      name: input.name === undefined ? row.name : this.requiredText(input.name),
      description: input.description === undefined ? row.description : this.optionalText(input.description),
      region: input.region === undefined ? row.region ?? null : this.optionalText(input.region),
      status: input.status ?? row.status,
    }, actor, ctx);
  }

  async updateExperienceCategory(id: string, input: UpdateExperienceCategoryDto, actor: string, ctx: AuditRequestContext) {
    if (!this.updateFields(input, ['slug', 'name', 'description', 'status']).length) throw new BadRequestException({ code: 'CATALOG_UPDATE_EMPTY' });
    const rows = await this.prisma.$queryRawUnsafe<CatalogRow[]>("SELECT id,slug,name,description,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM experience_categories WHERE id=$1::uuid", id);
    if (!rows[0]) throw new NotFoundException({ code: 'CATALOG_EXPERIENCE_CATEGORY_NOT_FOUND' });
    const row = rows[0];
    return this.updateSource('experience_categories', 'EXPERIENCE_CATEGORY', id, input.expectedUpdatedAt, {
      slug: input.slug === undefined ? row.slug : this.slug(input.slug),
      name: input.name === undefined ? row.name : this.requiredText(input.name),
      description: input.description === undefined ? row.description : this.optionalText(input.description),
      status: input.status ?? row.status,
    }, actor, ctx);
  }

  private async createSource(table: 'destinations' | 'experience_categories', entityType: string, data: { slug: string; name: string; description: string | null; region?: string | null }, actor: string, key: string, ctx: AuditRequestContext) {
    this.assertKey(key);
    const id = randomUUID();
    const scope = `catalog.${table}.create:${actor}`;
    const hash = this.hash(data);
    return this.prisma.$transaction(async tx => {
      const executor = tx as unknown as CatalogExecutor;
      if (await this.consumeIdempotency(executor, scope, key, hash, id)) return this.loadSnapshot(executor, scope, key);
      const rows = table === 'destinations'
        ? await tx.$queryRawUnsafe<CatalogRow[]>("INSERT INTO destinations(id,slug,name,description,region,status) VALUES($1::uuid,$2,$3,$4,$5,'ACTIVE') ON CONFLICT DO NOTHING RETURNING id,slug,name,description,region,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at", id, data.slug, data.name, data.description, data.region ?? null)
        : await tx.$queryRawUnsafe<CatalogRow[]>("INSERT INTO experience_categories(id,slug,name,description,status) VALUES($1::uuid,$2,$3,$4,'ACTIVE') ON CONFLICT DO NOTHING RETURNING id,slug,name,description,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at", id, data.slug, data.name, data.description);
      if (!rows[0]) throw new ConflictException({ code: 'CATALOG_SLUG_CONFLICT' });
      const projected = table === 'destinations' ? this.destinationProjection(rows[0]) : this.categoryProjection(rows[0]);
      await this.audit.record(tx, { actorType: 'HUMAN', actorUserId: actor, action: table === 'destinations' ? 'CATALOG_DESTINATION_CREATED' : 'CATALOG_EXPERIENCE_CATEGORY_CREATED', entityType, entityId: id, outcome: 'SUCCESS', requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent, metadata: { slug: data.slug } });
      return this.saveSnapshot(executor, scope, key, { ...projected, revisionUpdates: [] });
    });
  }

  private async updateSource(table: 'destinations' | 'experience_categories', entityType: string, id: string, expectedUpdatedAt: string, next: { slug: string; name: string; description: string | null; region?: string | null; status: string }, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async tx => {
      const rows = table === 'destinations'
        ? await tx.$queryRawUnsafe<CatalogRow[]>("UPDATE destinations SET slug=$2,name=$3,description=$4,region=$5,status=$6,updated_at=clock_timestamp() WHERE id=$1::uuid AND updated_at=$7::timestamptz RETURNING id,slug,name,description,region,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at", id, next.slug, next.name, next.description, next.region ?? null, next.status, expectedUpdatedAt)
        : await tx.$queryRawUnsafe<CatalogRow[]>("UPDATE experience_categories SET slug=$2,name=$3,description=$4,status=$5,updated_at=clock_timestamp() WHERE id=$1::uuid AND updated_at=$6::timestamptz RETURNING id,slug,name,description,status,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS created_at,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at", id, next.slug, next.name, next.description, next.status, expectedUpdatedAt);
      if (!rows[0]) {
        const exists = table === 'destinations'
          ? await tx.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM destinations WHERE id=$1::uuid', id)
          : await tx.$queryRawUnsafe<Array<{ id: string }>>('SELECT id FROM experience_categories WHERE id=$1::uuid', id);
        if (!exists[0]) throw new NotFoundException({ code: table === 'destinations' ? 'CATALOG_DESTINATION_NOT_FOUND' : 'CATALOG_EXPERIENCE_CATEGORY_NOT_FOUND' });
        throw new ConflictException({ code: 'REVISION_CONFLICT' });
      }
      const projected = table === 'destinations' ? this.destinationProjection(rows[0]) : this.categoryProjection(rows[0]);
      const affectedProducts = table === 'destinations'
        ? await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT DISTINCT travel_product_id AS id FROM product_destinations WHERE destination_id = $1::uuid ORDER BY travel_product_id',
          id,
        )
        : await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT DISTINCT travel_product_id AS id FROM product_experiences WHERE experience_category_id = $1::uuid ORDER BY travel_product_id',
          id,
        );
      const revisionUpdates = await this.revisions.refreshDrafts(tx as unknown as CatalogExecutor, affectedProducts.map(product => product.id), actor, ctx);
      await this.audit.record(tx, { actorType: 'HUMAN', actorUserId: actor, action: table === 'destinations' ? 'CATALOG_DESTINATION_UPDATED' : 'CATALOG_EXPERIENCE_CATEGORY_UPDATED', entityType, entityId: id, outcome: 'SUCCESS', requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent, metadata: { updatedFields: Object.keys(next), affectedProductCount: affectedProducts.length } });
      return { ...projected, revisionUpdates };
    });
  }

  private destinationProjection(row: CatalogRow) { return { id: row.id, slug: row.slug, name: row.name, description: row.description, region: row.region ?? null, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at }; }
  private categoryProjection(row: CatalogRow) { return { id: row.id, slug: row.slug, name: row.name, description: row.description, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at }; }

  private pagination(rawPage?: string, rawSize?: string) {
    const page = rawPage === undefined ? 1 : Number(rawPage);
    const pageSize = rawSize === undefined ? 20 : Number(rawSize);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return { page, pageSize };
  }
  private statusFilter(raw?: string) {
    if (raw === undefined) return null;
    if (!['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(raw)) throw new BadRequestException({ code: 'CATALOG_STATUS_INVALID' });
    return raw;
  }
  private searchFilter(raw?: string) {
    const value = raw?.trim() ?? '';
    if (value.length > 180 || /[\u0000-\u001f\u007f]/.test(value)) throw new BadRequestException({ code: 'CATALOG_SEARCH_INVALID' });
    return value || null;
  }
  private slug(raw: string) {
    const value = raw.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) throw new BadRequestException({ code: 'CATALOG_SLUG_INVALID' });
    return value;
  }
  private requiredText(raw: string) {
    const value = raw.trim();
    if (!value || /<\/?[a-z][^>]*>/i.test(value)) throw new BadRequestException({ code: 'CATALOG_TEXT_INVALID' });
    return value;
  }
  private optionalText(raw?: string | null) {
    if (raw === undefined || raw === null) return null;
    const value = raw.trim();
    if (/<\/?[a-z][^>]*>/i.test(value)) throw new BadRequestException({ code: 'CATALOG_TEXT_INVALID' });
    return value || null;
  }
  private updateFields(input: object, allowed: string[]) { return allowed.filter(field => Object.hasOwn(input, field)); }
  private assertKey(rawKey: string) {
    const key = rawKey?.trim() ?? '';
    if (key !== rawKey || key.length < 8 || key.length > 200 || /[\u0000-\u001f\u007f]/.test(key)) throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
  }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }

  private async consumeIdempotency(tx: CatalogExecutor, scope: string, key: string, hash: string, reference: string) {
    await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', scope + ':' + key);
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>('INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference,expires_at) VALUES($1,$2,$3,$4::uuid,clock_timestamp()+INTERVAL \'24 hours\') ON CONFLICT(scope,idempotency_key) DO NOTHING RETURNING id', scope, key, hash, reference);
    if (inserted[0]) return false;
    const old = await tx.$queryRawUnsafe<Array<{ request_hash: string; expired: boolean }>>('SELECT request_hash,expires_at<=clock_timestamp() expired FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2', scope, key);
    if (!old[0] || old[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (old[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return true;
  }
  private async loadSnapshot<T>(tx: CatalogExecutor, scope: string, key: string): Promise<T> {
    const rows = await tx.$queryRawUnsafe<Array<{ response_snapshot: unknown | null }>>('SELECT response_snapshot FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2', scope, key);
    if (!rows[0] || rows[0].response_snapshot === null) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot as T;
  }
  private async saveSnapshot<T>(tx: CatalogExecutor, scope: string, key: string, value: T): Promise<T> {
    const snapshot = JSON.parse(JSON.stringify(value)) as T;
    const changed = await tx.$executeRawUnsafe('UPDATE idempotency_records SET response_snapshot=$1::jsonb WHERE scope=$2 AND idempotency_key=$3 AND response_snapshot IS NULL', JSON.stringify(snapshot), scope, key);
    if (changed !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return snapshot;
  }
}
