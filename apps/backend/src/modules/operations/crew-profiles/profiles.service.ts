import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../../identity-access/audit/audit.service.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
interface ProfileRow {
  id: string;
  full_name: string;
  public_bio: string | null;
  phone_private: string | null;
  status: string;
  version: number;
}
export interface CrewProfileView {
  id: string;
  fullName: string;
  publicBio: string | null;
  status: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}
export interface CreateCrewProfileInput {
  fullName: string;
  publicBio?: string | null;
  phonePrivate?: string | null;
}
export interface UpdateCrewProfileInput {
  fullName?: string;
  publicBio?: string | null;
  phonePrivate?: string | null;
  expectedVersion: number;
}
const hash = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
const textValue = (value: string, field: string, max: number) => {
  const v = value.trim();
  if (!v || v.length > max)
    throw new BadRequestException({ code: 'INVALID_CREW_PROFILE_FIELD', message: field });
  return v;
};

@Injectable()
export class CrewProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(status?: string, search?: string, limit = 50, offset = 0): Promise<CrewProfileView[]> {
    const s = status?.trim() || null;
    const q = search?.trim() || null;
    const take = Math.min(Math.max(Number.isInteger(limit) ? limit : 50, 1), 100);
    const skip = Math.max(Number.isInteger(offset) ? offset : 0, 0);
    return this.prisma.$queryRawUnsafe<CrewProfileView[]>(
      `SELECT id, full_name AS "fullName", public_bio AS "publicBio", status, version,
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM crew_profiles
       WHERE ($1::varchar IS NULL OR status = $1)
         AND ($2::varchar IS NULL OR full_name ILIKE '%' || $2 || '%'
              OR COALESCE(public_bio, '') ILIKE '%' || $2 || '%')
       ORDER BY lower(full_name), id LIMIT $3 OFFSET $4`,
      s,
      q,
      take,
      skip,
    );
  }

  async create(
    input: CreateCrewProfileInput,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string }> {
    const fullName = textValue(input.fullName, 'fullName', 180);
    const bio = input.publicBio?.trim() || null;
    const phone = input.phonePrivate?.trim() || null;
    const canonical = { fullName, publicBio: bio, phonePrivate: phone };
    const id = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.claim(tx, 'crew.profile.create', key, hash(canonical), id);
      if (replay) return { id: replay };
      await tx.$executeRawUnsafe(
        `INSERT INTO crew_profiles (id, full_name, public_bio, phone_private, status, version, created_at, updated_at)
         VALUES ($1::uuid, $2, $3, $4, 'ACTIVE', 1, NOW(), NOW())`,
        id,
        fullName,
        bio,
        phone,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CREW_PROFILE_CREATED',
        entityType: 'CREW_PROFILE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { status: 'ACTIVE', version: 1 },
      });
      return { id };
    });
  }

  async update(
    id: string,
    input: UpdateCrewProfileInput,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; version: number }> {
    if (
      input.fullName === undefined &&
      input.publicBio === undefined &&
      input.phonePrivate === undefined
    ) {
      throw new BadRequestException({ code: 'EMPTY_CREW_PROFILE_UPDATE' });
    }
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) {
      throw new BadRequestException({ code: 'INVALID_EXPECTED_VERSION' });
    }
    const fullName =
      input.fullName === undefined ? undefined : textValue(input.fullName, 'fullName', 180);
    const bio = input.publicBio === undefined ? undefined : input.publicBio?.trim() || null;
    const phone = input.phonePrivate === undefined ? undefined : input.phonePrivate?.trim() || null;
    const canonical = {
      fullName: fullName ?? '__UNCHANGED__',
      publicBio: bio === undefined ? '__UNCHANGED__' : bio,
      phonePrivate: phone === undefined ? '__UNCHANGED__' : phone,
      expectedVersion: input.expectedVersion,
    };
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.claim(tx, `crew.profile.update:${id}`, key, hash(canonical), id);
      if (replay) return { id: replay, version: input.expectedVersion + 1 };
      const rows = await tx.$queryRawUnsafe<ProfileRow[]>(
        'SELECT id, full_name, public_bio, phone_private, status, version FROM crew_profiles WHERE id = $1::uuid FOR UPDATE',
        id,
      );
      const current = rows[0];
      if (!current) throw new NotFoundException({ code: 'CREW_PROFILE_NOT_FOUND' });
      if (current.status !== 'ACTIVE')
        throw new ConflictException({ code: 'CREW_PROFILE_NOT_ACTIVE' });
      if (current.version !== input.expectedVersion)
        throw new ConflictException({ code: 'CREW_PROFILE_VERSION_CONFLICT' });
      const changed = await tx.$executeRawUnsafe(
        `UPDATE crew_profiles SET full_name = $2, public_bio = $3, phone_private = $4,
          version = version + 1, updated_at = NOW()
         WHERE id = $1::uuid AND version = $5`,
        id,
        fullName ?? current.full_name,
        bio === undefined ? current.public_bio : bio,
        phone === undefined ? current.phone_private : phone,
        input.expectedVersion,
      );
      if (changed !== 1) throw new ConflictException({ code: 'CREW_PROFILE_VERSION_CONFLICT' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CREW_PROFILE_UPDATED',
        entityType: 'CREW_PROFILE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { version: input.expectedVersion + 1 },
      });
      return { id, version: input.expectedVersion + 1 };
    });
  }

  async deactivate(
    id: string,
    reason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; status: 'INACTIVE' }> {
    const why = textValue(reason, 'reason', 240);
    if (why.length < 8) throw new BadRequestException({ code: 'DEACTIVATION_REASON_TOO_SHORT' });
    const canonical = { id, reason: why, operation: 'DEACTIVATE' };
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.claim(
        tx,
        `crew.profile.deactivate:${id}`,
        key,
        hash(canonical),
        id,
      );
      if (replay) return { id: replay, status: 'INACTIVE' };
      const rows = await tx.$queryRawUnsafe<ProfileRow[]>(
        'SELECT id, full_name, public_bio, status, version FROM crew_profiles WHERE id = $1::uuid FOR UPDATE',
        id,
      );
      const profile = rows[0];
      if (!profile) throw new NotFoundException({ code: 'CREW_PROFILE_NOT_FOUND' });
      if (profile.status !== 'ACTIVE')
        throw new ConflictException({ code: 'CREW_PROFILE_NOT_ACTIVE' });
      const refs = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
        'SELECT count(*)::bigint AS count FROM departure_crew_roster_entries WHERE crew_profile_id = $1::uuid',
        id,
      );
      if (Number(refs[0]?.count ?? 0) > 0) {
        throw new ConflictException({
          code: 'CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES',
          message: 'Remove this profile from all Departure rosters before deactivation',
        });
      }
      const changed = await tx.$executeRawUnsafe(
        `UPDATE crew_profiles SET status = 'INACTIVE', version = version + 1, updated_at = NOW()
         WHERE id = $1::uuid AND status = 'ACTIVE'`,
        id,
      );
      if (changed !== 1) throw new ConflictException({ code: 'CREW_PROFILE_NOT_ACTIVE' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CREW_PROFILE_DEACTIVATED',
        entityType: 'CREW_PROFILE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: {
          previousStatus: profile.status,
          status: 'INACTIVE',
          version: profile.version + 1,
        },
      });
      return { id, status: 'INACTIVE' };
    });
  }

  async readPrivateContact(
    id: string,
    departureId: string,
    reason: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ phonePrivate: string | null }> {
    const why = reason?.trim() ?? '';
    if (why.length < 8 || why.length > 240) {
      throw new BadRequestException({ code: 'PRIVATE_CONTACT_REASON_REQUIRED' });
    }

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<{ phone_private: string | null }>>(
        `SELECT profile.phone_private
         FROM crew_profiles profile
         INNER JOIN departure_crew_roster_entries roster
           ON roster.crew_profile_id = profile.id
         WHERE profile.id = $1::uuid
           AND roster.departure_id = $2::uuid
           AND profile.status = 'ACTIVE'
         FOR SHARE OF profile, roster`,
        id,
        departureId,
      );
      if (!rows[0]) throw new NotFoundException({ code: 'CREW_PRIVATE_CONTACT_NOT_AVAILABLE' });

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CREW_PRIVATE_CONTACT_READ',
        entityType: 'CREW_PROFILE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: { departureId },
      });
      return { phonePrivate: rows[0].phone_private };
    });
  }

  private async claim(
    tx: Executor,
    scope: string,
    rawKey: string | undefined,
    requestHash: string,
    responseReference: string,
  ): Promise<string | null> {
    const key = rawKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference, created_at)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid, NOW())
       ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
      randomUUID(),
      scope,
      key,
      requestHash,
      responseReference,
    );
    if (inserted[0]) return null;
    const rows = await tx.$queryRawUnsafe<
      Array<{ request_hash: string; response_reference: string }>
    >(
      'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key,
    );
    const existing = rows[0];
    if (!existing || existing.request_hash !== requestHash)
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    return existing.response_reference;
  }
}
