import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';

export type PricingExecutor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;

export type PackageRow = {
  id: string;
  travel_product_id: string;
  currency: string;
  updated_at: string;
};
export type ProductRow = { id: string; status: string };
export type PackageSummaryRow = {
  id: string;
  travel_product_id: string;
  code: string;
  name: string;
  description: string | null;
  terms: string | null;
  pricing_mode: string;
  pricing_unit: string;
  min_participants: number;
  max_participants: number | null;
  base_amount: string;
  currency: string;
  is_public: boolean;
  is_active: boolean;
  valid_from: string;
  valid_until: string | null;
  created_at: string;
  updated_at: string;
};
export type TierRow = {
  id: string;
  price_package_id: string;
  min_participants: number;
  max_participants: number | null;
  base_amount: string;
  currency: string;
  created_at: string;
  updated_at: string;
};
export type EligibilityRow = {
  id: string;
  product_add_on_id: string;
  travel_product_id: string;
  price_package_id: string;
  package_code: string;
  departure_id: string;
  departure_reference: string;
  is_available: boolean;
  created_at: string;
  updated_at: string;
};
export type MeetingPointRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  map_url: string | null;
  meeting_instructions: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
export type AddOnRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  pricing_unit: string;
  base_amount: string;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
export type ProductAddOnRow = {
  id: string;
  travel_product_id: string;
  add_on_id: string;
  code: string;
  name: string;
  pricing_unit: string;
  base_amount: string;
  currency: string;
  is_active: boolean;
  is_available: boolean;
  min_quantity: number;
  max_quantity: number | null;
  has_legacy_price_override: boolean;
};
export type PackageInclusionRow = {
  id: string;
  price_package_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
export type PackageExclusionRow = {
  id: string;
  price_package_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
export type PackageMeetingPointPriceRow = {
  id: string;
  price_package_id: string;
  meeting_point_id: string;
  code: string;
  name: string;
  address: string;
  amount: string;
  currency: string;
  is_active: boolean;
};

export abstract class CatalogPricingBase {
  constructor(
    protected readonly prisma: PrismaService,
    protected readonly audit: AuditService,
    protected readonly revisions?: TravelProductRevisionCoordinator,
  ) {}

  protected async refreshProductDraft(
    tx: PricingExecutor,
    productId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    return this.revisions?.refreshDrafts(tx as never, [productId], actor, ctx) ?? [];
  }

  protected async refreshMeetingPointDrafts(
    tx: PricingExecutor,
    meetingPointId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT DISTINCT p.travel_product_id AS id
       FROM package_meeting_point_prices pmp
       JOIN price_packages p ON p.id = pmp.price_package_id
       WHERE pmp.meeting_point_id = $1::uuid
       ORDER BY p.travel_product_id`,
      meetingPointId,
    );
    return (
      this.revisions?.refreshDrafts(
        tx as never,
        rows.map((row) => row.id),
        actor,
        ctx,
      ) ?? []
    );
  }

  protected async refreshAddOnDrafts(
    tx: PricingExecutor,
    addOnId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT DISTINCT travel_product_id AS id
       FROM product_add_ons
       WHERE add_on_id = $1::uuid
       ORDER BY travel_product_id`,
      addOnId,
    );
    return (
      this.revisions?.refreshDrafts(
        tx as never,
        rows.map((row) => row.id),
        actor,
        ctx,
      ) ?? []
    );
  }

  protected async requireProduct(
    tx: PricingExecutor,
    productId: string,
    lock = false,
  ): Promise<ProductRow> {
    const rows = await tx.$queryRawUnsafe<ProductRow[]>(
      `SELECT id, status FROM travel_products WHERE id = $1::uuid ${lock ? 'FOR UPDATE' : ''}`,
      productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    return rows[0];
  }

  protected async requirePackage(
    tx: PricingExecutor,
    packageId: string,
    lock = false,
  ): Promise<PackageRow> {
    const rows = await tx.$queryRawUnsafe<PackageRow[]>(
      `SELECT id, travel_product_id, trim(currency) AS currency,
              to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at
       FROM price_packages WHERE id = $1::uuid ${lock ? 'FOR UPDATE' : ''}`,
      packageId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PRICE_PACKAGE_NOT_FOUND' });
    return rows[0];
  }

  protected async requireProductAddOn(
    tx: PricingExecutor,
    productId: string,
    productAddOnId: string,
    lock = false,
  ) {
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM product_add_ons
       WHERE id = $1::uuid AND travel_product_id = $2::uuid ${lock ? 'FOR UPDATE' : ''}`,
      productAddOnId,
      productId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PRODUCT_ADD_ON_NOT_FOUND' });
    return rows[0];
  }

  protected assertIdempotencyKey(rawKey: string) {
    const key = rawKey?.trim() ?? '';
    if (key !== rawKey || key.length < 8 || key.length > 200 || /[\u0000-\u001f\u007f]/.test(key)) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
  }

  protected hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  protected async consumeIdempotency(
    tx: PricingExecutor,
    scope: string,
    key: string,
    hash: string,
    reference: string,
  ) {
    await tx.$queryRawUnsafe<Array<{ acquired: number }>>(
      'WITH lock_result AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))) SELECT 1 AS acquired FROM lock_result',
      scope + ':' + key,
    );
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      "INSERT INTO idempotency_records(scope,idempotency_key,request_hash,response_reference,expires_at) VALUES($1,$2,$3,$4::uuid,clock_timestamp()+INTERVAL '24 hours') ON CONFLICT(scope,idempotency_key) DO NOTHING RETURNING id",
      scope,
      key,
      hash,
      reference,
    );
    if (inserted[0]) return false;
    const old = await tx.$queryRawUnsafe<Array<{ request_hash: string; expired: boolean }>>(
      'SELECT request_hash,expires_at<=clock_timestamp() expired FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope,
      key,
    );
    if (!old[0] || old[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (old[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return true;
  }

  protected async loadSnapshot<T>(tx: PricingExecutor, scope: string, key: string): Promise<T> {
    const rows = await tx.$queryRawUnsafe<Array<{ response_snapshot: unknown | null }>>(
      'SELECT response_snapshot FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2',
      scope,
      key,
    );
    if (!rows[0] || rows[0].response_snapshot === null)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return rows[0].response_snapshot as T;
  }

  protected async saveSnapshot<T>(
    tx: PricingExecutor,
    scope: string,
    key: string,
    value: T,
  ): Promise<T> {
    const snapshot = JSON.parse(JSON.stringify(value)) as T;
    const changed = await tx.$executeRawUnsafe(
      'UPDATE idempotency_records SET response_snapshot=$1::jsonb WHERE scope=$2 AND idempotency_key=$3 AND response_snapshot IS NULL',
      JSON.stringify(snapshot),
      scope,
      key,
    );
    if (changed !== 1) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    return snapshot;
  }

  protected mapCatalogWriteError(error: unknown, entity: 'MEETING_POINT' | 'ADD_ON'): never {
    const message = error instanceof Error ? error.message : String(error);
    const table = entity === 'MEETING_POINT' ? 'meeting_points' : 'add_ons';
    if (message.includes('product_add_on_eligibilities')) {
      throw new ConflictException({ code: 'ADD_ON_ELIGIBILITY_CONFLICT' });
    }
    if (message.includes('product_add_ons')) {
      throw new ConflictException({ code: 'PRODUCT_ADD_ON_MAPPING_CONFLICT' });
    }
    if (
      message.includes('package_meeting_point_prices') ||
      message.includes('departure_meeting_points')
    ) {
      throw new ConflictException({ code: 'MEETING_POINT_MAPPING_IN_USE' });
    }
    if (
      message.includes(table) &&
      (message.includes('_code_key') || message.includes('unique constraint'))
    ) {
      throw new ConflictException({
        code: entity === 'MEETING_POINT' ? 'MEETING_POINT_CODE_CONFLICT' : 'ADD_ON_CODE_CONFLICT',
      });
    }
    throw error;
  }
}
