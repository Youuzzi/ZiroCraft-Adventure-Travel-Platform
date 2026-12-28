import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../../identity-access/audit/audit.service.js';

type Executor = Pick<PrismaService, '$queryRaw' | '$executeRaw'>;

interface CrewProfileRow {
  id: string;
  full_name: string;
  status: string;
}

interface RosterEntryRow {
  id: string;
  departure_id: string;
  crew_profile_id: string;
  role_label: string;
  notes: string | null;
  version: number;
}

export interface CrewRosterView {
  id: string;
  departureId: string;
  crewProfileId: string;
  crewName: string;
  roleLabel: string;
  notes: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCrewRosterInput {
  crewProfileId: string;
  roleLabel: string;
  notes?: string | null;
}

export interface UpdateCrewRosterInput {
  crewProfileId?: string | null;
  roleLabel?: string | null;
  notes?: string | null;
  expectedVersion: number;
}

function requestHash(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}

function normalizeRoleLabel(value: string): string {
  const normalized = value.trim();
  if (normalized.length === 0 || normalized.length > 80) {
    throw new BadRequestException({
      code: 'INVALID_CREW_ROLE_LABEL',
      message: 'Role label must contain 1 to 80 non-whitespace characters',
    });
  }
  return normalized;
}

@Injectable()
export class CrewRosterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(departureId: string): Promise<CrewRosterView[]> {
    const departure = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM departures
      WHERE id = ${departureId}::uuid
      LIMIT 1
    `;
    if (!departure[0]) {
      throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    }

    const rows = await this.prisma.$queryRaw<CrewRosterView[]>`
      SELECT
        entry.id,
        entry.departure_id AS "departureId",
        entry.crew_profile_id AS "crewProfileId",
        profile.full_name AS "crewName",
        entry.role_label AS "roleLabel",
        entry.notes,
        entry.version,
        entry.created_at AS "createdAt",
        entry.updated_at AS "updatedAt"
      FROM departure_crew_roster_entries entry
      INNER JOIN crew_profiles profile ON profile.id = entry.crew_profile_id
      WHERE entry.departure_id = ${departureId}::uuid
      ORDER BY lower(btrim(entry.role_label)), profile.full_name, entry.id
    `;
    // phone_private is deliberately not selected or exposed by this read path.
    return rows;
  }

  async create(
    departureId: string,
    input: CreateCrewRosterInput,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ): Promise<{ id: string }> {
    const roleLabel = normalizeRoleLabel(input.roleLabel);
    const notes = input.notes ?? null;
    const canonical = {
      crewProfileId: input.crewProfileId,
      roleLabel,
      notes,
    };
    const scope = `operations.crew.roster.create:${departureId}`;
    const entryId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      const claim = await this.claimIdempotency(
        tx,
        scope,
        idempotencyKey,
        requestHash(canonical),
        entryId,
      );
      if (claim.replayed) {
        return { id: claim.responseReference };
      }

      await this.lockDeparture(tx, departureId);
      const profile = await this.lockCrewProfile(tx, input.crewProfileId, true);
      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM departure_crew_roster_entries
        WHERE departure_id = ${departureId}::uuid
          AND crew_profile_id = ${profile.id}::uuid
          AND lower(btrim(role_label)) = lower(btrim(${roleLabel}))
        LIMIT 1
      `;
      if (duplicate[0]) {
        throw new ConflictException({
          code: 'CREW_ROSTER_ENTRY_ALREADY_EXISTS',
          message: 'This crew profile already has the same role on this Departure',
        });
      }

      await tx.$executeRaw`
        INSERT INTO departure_crew_roster_entries (
          id, departure_id, crew_profile_id, role_label, notes,
          created_by_user_id, updated_by_user_id,
          created_at, updated_at, version
        )
        VALUES (
          ${entryId}::uuid, ${departureId}::uuid, ${profile.id}::uuid,
          ${roleLabel}, ${notes}, ${actorUserId}::uuid, ${actorUserId}::uuid,
          NOW(), NOW(), 1
        )
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'OPERATIONS_CREW_ROSTER_CREATED',
        entityType: 'DEPARTURE_CREW_ROSTER_ENTRY',
        entityId: entryId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { departureId, crewProfileId: profile.id, version: 1 },
      });
      return { id: entryId };
    });
  }

  async update(
    departureId: string,
    entryId: string,
    input: UpdateCrewRosterInput,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ): Promise<{ id: string }> {
    if (
      input.crewProfileId === null ||
      input.roleLabel === null ||
      (input.crewProfileId === undefined &&
        input.roleLabel === undefined &&
        input.notes === undefined)
    ) {
      throw new BadRequestException({
        code: 'INVALID_CREW_ROSTER_PATCH',
        message: 'Provide at least one valid roster field to update',
      });
    }
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) {
      throw new BadRequestException({ code: 'INVALID_EXPECTED_VERSION' });
    }

    const normalizedRole =
      input.roleLabel === undefined ? undefined : normalizeRoleLabel(input.roleLabel);
    const canonical = {
      crewProfileId: input.crewProfileId ?? '__UNCHANGED__',
      roleLabel: normalizedRole ?? '__UNCHANGED__',
      notes: input.notes === undefined ? '__UNCHANGED__' : input.notes,
      expectedVersion: input.expectedVersion,
    };
    const scope = `operations.crew.roster.update:${departureId}:${entryId}`;

    return this.prisma.$transaction(async (tx) => {
      const claim = await this.claimIdempotency(
        tx,
        scope,
        idempotencyKey,
        requestHash(canonical),
        entryId,
      );
      if (claim.replayed) {
        return { id: claim.responseReference };
      }

      await this.lockDeparture(tx, departureId);
      const beforeLock = await this.findEntry(tx, departureId, entryId, false);
      if (!beforeLock) {
        throw new NotFoundException({ code: 'CREW_ROSTER_ENTRY_NOT_FOUND' });
      }

      const targetProfileId = input.crewProfileId ?? beforeLock.crew_profile_id;
      const profileIds = [...new Set([beforeLock.crew_profile_id, targetProfileId])].sort();
      const profiles = new Map<string, CrewProfileRow>();
      for (const profileId of profileIds) {
        profiles.set(
          profileId,
          await this.lockCrewProfile(
            tx,
            profileId,
            profileId === targetProfileId && targetProfileId !== beforeLock.crew_profile_id,
          ),
        );
      }

      const current = await this.findEntry(tx, departureId, entryId, true);
      if (!current) {
        throw new NotFoundException({ code: 'CREW_ROSTER_ENTRY_NOT_FOUND' });
      }
      if (
        current.version !== input.expectedVersion ||
        current.crew_profile_id !== beforeLock.crew_profile_id
      ) {
        throw new ConflictException({
          code: 'CREW_ROSTER_VERSION_CONFLICT',
          message: 'The roster entry changed; reload it before updating',
        });
      }

      const roleLabel = normalizedRole ?? current.role_label;
      const notes = input.notes === undefined ? current.notes : input.notes;
      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM departure_crew_roster_entries
        WHERE departure_id = ${departureId}::uuid
          AND crew_profile_id = ${targetProfileId}::uuid
          AND lower(btrim(role_label)) = lower(btrim(${roleLabel}))
          AND id <> ${entryId}::uuid
        LIMIT 1
      `;
      if (duplicate[0]) {
        throw new ConflictException({
          code: 'CREW_ROSTER_ROLE_ALREADY_EXISTS',
          message: 'This crew profile already has the same role on this Departure',
        });
      }

      await tx.$executeRaw`
        UPDATE departure_crew_roster_entries
        SET crew_profile_id = ${targetProfileId}::uuid,
            role_label = ${roleLabel},
            notes = ${notes},
            updated_by_user_id = ${actorUserId}::uuid,
            updated_at = NOW(),
            version = version + 1
        WHERE id = ${entryId}::uuid
          AND departure_id = ${departureId}::uuid
          AND version = ${input.expectedVersion}
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'OPERATIONS_CREW_ROSTER_UPDATED',
        entityType: 'DEPARTURE_CREW_ROSTER_ENTRY',
        entityId: entryId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: {
          departureId,
          crewProfileId: profiles.get(targetProfileId)?.id,
          version: input.expectedVersion + 1,
        },
      });
      return { id: entryId };
    });
  }

  async remove(
    departureId: string,
    entryId: string,
    idempotencyKey: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ): Promise<{ id: string; deleted: true }> {
    const scope = `operations.crew.roster.delete:${departureId}:${entryId}`;
    const canonical = { departureId, entryId, operation: 'DELETE' };

    return this.prisma.$transaction(async (tx) => {
      const claim = await this.claimIdempotency(
        tx,
        scope,
        idempotencyKey,
        requestHash(canonical),
        entryId,
      );
      if (claim.replayed) {
        return { id: claim.responseReference, deleted: true };
      }

      await this.lockDeparture(tx, departureId);
      const beforeLock = await this.findEntry(tx, departureId, entryId, false);
      if (!beforeLock) {
        throw new NotFoundException({ code: 'CREW_ROSTER_ENTRY_NOT_FOUND' });
      }

      await this.lockCrewProfile(tx, beforeLock.crew_profile_id, false);
      const current = await this.findEntry(tx, departureId, entryId, true);
      if (!current) {
        throw new NotFoundException({ code: 'CREW_ROSTER_ENTRY_NOT_FOUND' });
      }
      if (current.crew_profile_id !== beforeLock.crew_profile_id) {
        throw new ConflictException({
          code: 'CREW_ROSTER_VERSION_CONFLICT',
          message: 'The roster entry changed; reload it before removing',
        });
      }

      await tx.$executeRaw`
        DELETE FROM departure_crew_roster_entries
        WHERE id = ${entryId}::uuid
          AND departure_id = ${departureId}::uuid
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'OPERATIONS_CREW_ROSTER_DELETED',
        entityType: 'DEPARTURE_CREW_ROSTER_ENTRY',
        entityId: entryId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { departureId },
      });
      return { id: entryId, deleted: true };
    });
  }

  private async lockDeparture(tx: Executor, departureId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM departures
      WHERE id = ${departureId}::uuid
      FOR UPDATE
    `;
    if (!rows[0]) {
      throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });
    }
  }

  private async lockCrewProfile(
    tx: Executor,
    crewProfileId: string,
    requireActive: boolean,
  ): Promise<CrewProfileRow> {
    const rows = await tx.$queryRaw<CrewProfileRow[]>`
      SELECT id, full_name, status
      FROM crew_profiles
      WHERE id = ${crewProfileId}::uuid
      FOR UPDATE
    `;
    const profile = rows[0];
    if (!profile) {
      throw new NotFoundException({ code: 'CREW_PROFILE_NOT_FOUND' });
    }
    if (requireActive && profile.status !== 'ACTIVE') {
      throw new UnprocessableEntityException({
        code: 'CREW_NOT_ASSIGNABLE',
        message: 'Only active CrewProfile records can be rostered',
      });
    }
    return profile;
  }

  private async findEntry(
    tx: Executor,
    departureId: string,
    entryId: string,
    forUpdate: boolean,
  ): Promise<RosterEntryRow | null> {
    const rows = forUpdate
      ? await tx.$queryRaw<RosterEntryRow[]>`
          SELECT id, departure_id, crew_profile_id, role_label, notes, version
          FROM departure_crew_roster_entries
          WHERE id = ${entryId}::uuid AND departure_id = ${departureId}::uuid
          FOR UPDATE
        `
      : await tx.$queryRaw<RosterEntryRow[]>`
          SELECT id, departure_id, crew_profile_id, role_label, notes, version
          FROM departure_crew_roster_entries
          WHERE id = ${entryId}::uuid AND departure_id = ${departureId}::uuid
        `;
    return rows[0] ?? null;
  }

  private async claimIdempotency(
    tx: Executor,
    scope: string,
    rawKey: string | undefined,
    hash: string,
    responseReference: string,
  ): Promise<{ replayed: boolean; responseReference: string }> {
    const key = rawKey?.trim();
    if (!key || key.length > 200) {
      throw new BadRequestException({
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        message: 'A non-empty Idempotency-Key of at most 200 characters is required',
      });
    }

    const inserted = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO idempotency_records (
        id, scope, idempotency_key, request_hash, response_reference, created_at
      )
      VALUES (
        ${randomUUID()}::uuid, ${scope}, ${key}, ${hash},
        ${responseReference}::uuid, NOW()
      )
      ON CONFLICT (scope, idempotency_key) DO NOTHING
      RETURNING id
    `;
    if (inserted[0]) {
      return { replayed: false, responseReference };
    }

    const existing = await tx.$queryRaw<
      Array<{
        request_hash: string;
        response_reference: string;
      }>
    >`
      SELECT request_hash, response_reference
      FROM idempotency_records
      WHERE scope = ${scope} AND idempotency_key = ${key}
      FOR UPDATE
    `;
    const record = existing[0];
    if (!record) {
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'The idempotency record could not be resolved; retry with the same key',
      });
    }
    if (record.request_hash !== hash) {
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'This Idempotency-Key was already used with a different request',
      });
    }
    return { replayed: true, responseReference: record.response_reference };
  }
}
