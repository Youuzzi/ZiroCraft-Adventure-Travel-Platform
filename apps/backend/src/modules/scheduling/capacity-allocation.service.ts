import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';

export type DepartureCapacityUnit = 'PARTICIPANT' | 'GROUP';

type CapacityTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type AllocationRow = { allocation_id: string };
type CapacityRow = { id: string };

export type ReserveCapacityInput = {
  departureId: string;
  bookingId: string;
  participantCount: number;
  capacityUnit: DepartureCapacityUnit;
  allocationSequence?: number;
};

export type ReleaseCapacityInput = {
  departureId: string;
  bookingId: string;
  allocationSequence: number;
};

export type CohortParticipantInput = { participantId: string; assignmentId: string };
export type JoinCohortInput = {
  departureId: string;
  bookingId: string;
  capacityUnit: DepartureCapacityUnit;
  participants: CohortParticipantInput[];
};
export type ReleaseParticipantMembershipInput = { assignmentId: string; participantId: string };

@Injectable()
export class CapacityAllocationService {
  async reserve(
    tx: CapacityTransaction,
    input: ReserveCapacityInput,
  ): Promise<{ allocationId: string; capacityUnits: number }> {
    this.validateReserveInput(input);
    const capacityUnits = input.capacityUnit === 'PARTICIPANT' ? input.participantCount : 1;
    const allocationSequence = input.allocationSequence ?? 1;

    const rows = await tx.$queryRawUnsafe<AllocationRow[]>(
      'WITH reserved_departure AS (' +
        ' UPDATE departures ' +
        ' SET capacity_allocated = capacity_allocated + $4::integer ' +
        ' WHERE id = $1::uuid ' +
        " AND status = 'PUBLISHED' " +
        ' AND capacity_unit = $3 ' +
        ' AND booking_opens_at <= clock_timestamp() ' +
        ' AND booking_closes_at > clock_timestamp() ' +
        ' AND starts_at > clock_timestamp() ' +
        ' AND capacity_total - capacity_allocated >= $4::integer ' +
        ' RETURNING id' +
        ') ' +
        'INSERT INTO capacity_allocations (' +
        ' departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at' +
        ') ' +
        "SELECT id, $2::uuid, $5::integer, $4::integer, $6::integer, 'ACTIVE', clock_timestamp() " +
        'FROM reserved_departure ' +
        'RETURNING id::text AS allocation_id',
      input.departureId,
      input.bookingId,
      input.capacityUnit,
      capacityUnits,
      allocationSequence,
      input.participantCount,
    );

    if (!rows[0]) {
      throw new ConflictException({ code: 'DEPARTURE_CAPACITY_UNAVAILABLE' });
    }

    return { allocationId: rows[0].allocation_id, capacityUnits };
  }

  async release(
    tx: CapacityTransaction,
    input: ReleaseCapacityInput,
  ): Promise<{ released: boolean; capacityUnits: number }> {
    if (
      !this.isUuid(input.departureId) ||
      !this.isUuid(input.bookingId) ||
      !Number.isSafeInteger(input.allocationSequence) ||
      input.allocationSequence < 1
    ) {
      throw new BadRequestException({ code: 'CAPACITY_RELEASE_REQUEST_INVALID' });
    }

    const departures = await tx.$queryRawUnsafe<CapacityRow[]>(
      'SELECT id::text AS id FROM departures WHERE id = $1::uuid FOR UPDATE',
      input.departureId,
    );
    if (!departures[0]) throw new NotFoundException({ code: 'DEPARTURE_NOT_FOUND' });

    const allocations = await tx.$queryRawUnsafe<Array<{ id: string; capacity_units: number }>>(
      'SELECT id::text AS id, capacity_units FROM capacity_allocations ' +
        'WHERE departure_id = $1::uuid AND booking_id = $2::uuid ' +
        "AND allocation_sequence = $3::integer AND status = 'ACTIVE' FOR UPDATE",
      input.departureId,
      input.bookingId,
      input.allocationSequence,
    );
    const allocation = allocations[0];
    if (!allocation) return { released: false, capacityUnits: 0 };

    const memberships = await tx.$queryRawUnsafe<Array<{ id: string; assignment_id: string }>>(
      'SELECT id::text AS id, assignment_id::text AS assignment_id FROM capacity_allocation_participants ' +
        "WHERE capacity_allocation_id = $1::uuid AND status = 'ACTIVE' ORDER BY booking_participant_id FOR UPDATE",
      allocation.id,
    );
    if (memberships.length === 0)
      throw new InternalServerErrorException({ code: 'CAPACITY_ALLOCATION_MEMBERSHIP_MISSING' });

    const releasedAssignments = await tx.$queryRawUnsafe<CapacityRow[]>(
      "UPDATE booking_participant_departure_assignments SET status = 'RELEASED', released_at = clock_timestamp() " +
        "WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE' RETURNING id::text AS id",
      memberships.map((item) => item.assignment_id),
    );
    if (releasedAssignments.length !== memberships.length) {
      throw new InternalServerErrorException({
        code: 'CAPACITY_ASSIGNMENT_RELEASE_INVARIANT_VIOLATION',
      });
    }
    const releasedMemberships = await tx.$queryRawUnsafe<CapacityRow[]>(
      "UPDATE capacity_allocation_participants SET status = 'RELEASED', released_at = clock_timestamp() " +
        "WHERE capacity_allocation_id = $1::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
      allocation.id,
    );
    if (releasedMemberships.length !== memberships.length) {
      throw new InternalServerErrorException({
        code: 'CAPACITY_MEMBERSHIP_RELEASE_INVARIANT_VIOLATION',
      });
    }

    const releasedAllocation = await tx.$queryRawUnsafe<CapacityRow[]>(
      "UPDATE capacity_allocations SET status = 'RELEASED', capacity_units = 0, released_at = clock_timestamp() " +
        "WHERE id = $1::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
      allocation.id,
    );
    if (!releasedAllocation[0])
      throw new InternalServerErrorException({ code: 'CAPACITY_ALLOCATION_RELEASE_FAILED' });

    const updated = await tx.$queryRawUnsafe<CapacityRow[]>(
      'UPDATE departures SET capacity_allocated = capacity_allocated - $2::integer ' +
        'WHERE id = $1::uuid AND capacity_allocated >= $2::integer RETURNING id::text AS id',
      input.departureId,
      allocation.capacity_units,
    );
    if (!updated[0])
      throw new InternalServerErrorException({ code: 'CAPACITY_COUNTER_INVARIANT_VIOLATION' });

    return { released: true, capacityUnits: allocation.capacity_units };
  }

  async joinCohort(
    tx: CapacityTransaction,
    input: JoinCohortInput,
  ): Promise<{ allocationId: string; addedCapacityUnits: number }> {
    if (
      !this.isUuid(input.departureId) ||
      !this.isUuid(input.bookingId) ||
      !['PARTICIPANT', 'GROUP'].includes(input.capacityUnit) ||
      input.participants.length < 1 ||
      input.participants.some(
        (item) => !this.isUuid(item.participantId) || !this.isUuid(item.assignmentId),
      ) ||
      new Set(input.participants.map((item) => item.participantId)).size !==
        input.participants.length
    ) {
      throw new BadRequestException({ code: 'CAPACITY_COHORT_JOIN_REQUEST_INVALID' });
    }

    const existing = await tx.$queryRawUnsafe<Array<{ id: string; capacity_units: number }>>(
      'SELECT id::text AS id, capacity_units FROM capacity_allocations ' +
        "WHERE booking_id = $1::uuid AND departure_id = $2::uuid AND status = 'ACTIVE' FOR UPDATE",
      input.bookingId,
      input.departureId,
    );
    let allocationId: string;
    let addedCapacityUnits = 0;
    if (existing[0]) {
      allocationId = existing[0].id;
      addedCapacityUnits = input.capacityUnit === 'PARTICIPANT' ? input.participants.length : 0;
      if (addedCapacityUnits > 0) {
        const reserved = await tx.$queryRawUnsafe<CapacityRow[]>(
          'UPDATE departures SET capacity_allocated = capacity_allocated + $2::integer ' +
            "WHERE id = $1::uuid AND status = 'PUBLISHED' AND capacity_unit = $3 " +
            'AND booking_opens_at <= clock_timestamp() AND booking_closes_at > clock_timestamp() ' +
            'AND starts_at > clock_timestamp() AND capacity_total - capacity_allocated >= $2::integer ' +
            'RETURNING id::text AS id',
          input.departureId,
          addedCapacityUnits,
          input.capacityUnit,
        );
        if (!reserved[0]) throw new ConflictException({ code: 'DEPARTURE_CAPACITY_UNAVAILABLE' });
        const updated = await tx.$queryRawUnsafe<CapacityRow[]>(
          'UPDATE capacity_allocations SET capacity_units = capacity_units + $2::integer ' +
            "WHERE id = $1::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
          allocationId,
          addedCapacityUnits,
        );
        if (!updated[0]) throw new ConflictException({ code: 'CAPACITY_COHORT_CHANGED' });
      }
    } else {
      addedCapacityUnits = input.capacityUnit === 'PARTICIPANT' ? input.participants.length : 1;
      const sequences = await tx.$queryRawUnsafe<Array<{ allocation_sequence: number }>>(
        'SELECT COALESCE(MAX(allocation_sequence), 0)::integer + 1 AS allocation_sequence ' +
          'FROM capacity_allocations WHERE booking_id = $1::uuid',
        input.bookingId,
      );
      const sequence = sequences[0]?.allocation_sequence ?? 1;
      const created = await tx.$queryRawUnsafe<AllocationRow[]>(
        'WITH reserved_departure AS (' +
          ' UPDATE departures SET capacity_allocated = capacity_allocated + $3::integer ' +
          " WHERE id = $1::uuid AND status = 'PUBLISHED' AND capacity_unit = $2 " +
          ' AND booking_opens_at <= clock_timestamp() AND booking_closes_at > clock_timestamp() ' +
          ' AND starts_at > clock_timestamp() AND capacity_total - capacity_allocated >= $3::integer ' +
          ' RETURNING id' +
          ') INSERT INTO capacity_allocations (' +
          'departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at' +
          ") SELECT id, $4::uuid, $5::integer, $3::integer, $6::integer, 'ACTIVE', clock_timestamp() " +
          'FROM reserved_departure RETURNING id::text AS allocation_id',
        input.departureId,
        input.capacityUnit,
        addedCapacityUnits,
        input.bookingId,
        sequence,
        input.participants.length,
      );
      if (!created[0]) throw new ConflictException({ code: 'DEPARTURE_CAPACITY_UNAVAILABLE' });
      allocationId = created[0].allocation_id;
    }

    for (const participant of input.participants) {
      const inserted = await tx.$queryRawUnsafe<CapacityRow[]>(
        'INSERT INTO capacity_allocation_participants (' +
          'capacity_allocation_id, booking_id, booking_participant_id, assignment_id, status, allocated_at' +
          ") VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'ACTIVE', clock_timestamp()) " +
          'RETURNING id::text AS id',
        allocationId,
        input.bookingId,
        participant.participantId,
        participant.assignmentId,
      );
      if (!inserted[0])
        throw new InternalServerErrorException({
          code: 'CAPACITY_COHORT_MEMBERSHIP_CREATE_FAILED',
        });
    }
    return { allocationId, addedCapacityUnits };
  }

  async releaseParticipantMembership(
    tx: CapacityTransaction,
    input: ReleaseParticipantMembershipInput,
  ): Promise<{ released: boolean; capacityUnits: number }> {
    if (!this.isUuid(input.assignmentId) || !this.isUuid(input.participantId)) {
      throw new BadRequestException({ code: 'CAPACITY_MEMBERSHIP_RELEASE_REQUEST_INVALID' });
    }
    const memberships = await tx.$queryRawUnsafe<
      Array<{ id: string; capacity_allocation_id: string }>
    >(
      'SELECT id::text AS id, capacity_allocation_id::text AS capacity_allocation_id ' +
        'FROM capacity_allocation_participants WHERE assignment_id = $1::uuid ' +
        "AND booking_participant_id = $2::uuid AND status = 'ACTIVE' LIMIT 1",
      input.assignmentId,
      input.participantId,
    );
    const membership = memberships[0];
    if (!membership) return { released: false, capacityUnits: 0 };

    const allocations = await tx.$queryRawUnsafe<
      Array<{
        id: string;
        capacity_units: number;
        status: string;
        departure_id: string;
        capacity_unit: string;
      }>
    >(
      'SELECT allocation.id::text AS id, allocation.capacity_units, allocation.status, ' +
        'allocation.departure_id::text AS departure_id, departure.capacity_unit ' +
        'FROM capacity_allocations allocation JOIN departures departure ON departure.id = allocation.departure_id ' +
        'WHERE allocation.id = $1::uuid FOR UPDATE OF allocation',
      membership.capacity_allocation_id,
    );
    const allocation = allocations[0];
    if (!allocation || allocation.status !== 'ACTIVE' || allocation.capacity_units < 1) {
      throw new InternalServerErrorException({ code: 'CAPACITY_ALLOCATION_INVARIANT_VIOLATION' });
    }
    const locked = await tx.$queryRawUnsafe<CapacityRow[]>(
      'SELECT id::text AS id FROM capacity_allocation_participants ' +
        "WHERE id = $1::uuid AND status = 'ACTIVE' FOR UPDATE",
      membership.id,
    );
    if (!locked[0]) return { released: false, capacityUnits: 0 };

    const assignmentRows = await tx.$queryRawUnsafe<CapacityRow[]>(
      "UPDATE booking_participant_departure_assignments SET status = 'RELEASED', released_at = clock_timestamp() " +
        "WHERE id = $1::uuid AND booking_participant_id = $2::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
      input.assignmentId,
      input.participantId,
    );
    if (!assignmentRows[0])
      throw new InternalServerErrorException({
        code: 'CAPACITY_ASSIGNMENT_RELEASE_INVARIANT_VIOLATION',
      });

    const others = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
      'SELECT count(*)::bigint AS count FROM capacity_allocation_participants ' +
        "WHERE capacity_allocation_id = $1::uuid AND status = 'ACTIVE' AND id <> $2::uuid",
      allocation.id,
      membership.id,
    );
    const capacityUnits =
      allocation.capacity_unit === 'PARTICIPANT' ? 1 : (others[0]?.count ?? 0n) === 0n ? 1 : 0;

    const released = await tx.$queryRawUnsafe<CapacityRow[]>(
      "UPDATE capacity_allocation_participants SET status = 'RELEASED', released_at = clock_timestamp() " +
        "WHERE id = $1::uuid AND status = 'ACTIVE' RETURNING id::text AS id",
      membership.id,
    );
    if (!released[0]) return { released: false, capacityUnits: 0 };

    if (capacityUnits > 0) {
      const updatedAllocation = await tx.$queryRawUnsafe<CapacityRow[]>(
        'UPDATE capacity_allocations SET capacity_units = capacity_units - $2::integer, ' +
          "status = CASE WHEN capacity_units - $2::integer = 0 THEN 'RELEASED' ELSE status END, " +
          'released_at = CASE WHEN capacity_units - $2::integer = 0 THEN clock_timestamp() ELSE released_at END ' +
          "WHERE id = $1::uuid AND status = 'ACTIVE' AND capacity_units >= $2::integer RETURNING id::text AS id",
        allocation.id,
        capacityUnits,
      );
      if (!updatedAllocation[0])
        throw new InternalServerErrorException({
          code: 'CAPACITY_ALLOCATION_COUNTER_INVARIANT_VIOLATION',
        });
      const updatedDeparture = await tx.$queryRawUnsafe<CapacityRow[]>(
        'UPDATE departures SET capacity_allocated = capacity_allocated - $2::integer ' +
          'WHERE id = $1::uuid AND capacity_allocated >= $2::integer RETURNING id::text AS id',
        allocation.departure_id,
        capacityUnits,
      );
      if (!updatedDeparture[0])
        throw new InternalServerErrorException({
          code: 'DEPARTURE_CAPACITY_COUNTER_INVARIANT_VIOLATION',
        });
    }
    return { released: true, capacityUnits };
  }

  private validateReserveInput(input: ReserveCapacityInput): void {
    if (
      !this.isUuid(input.departureId) ||
      !this.isUuid(input.bookingId) ||
      !Number.isSafeInteger(input.participantCount) ||
      input.participantCount < 1 ||
      !['PARTICIPANT', 'GROUP'].includes(input.capacityUnit) ||
      (input.allocationSequence !== undefined &&
        (!Number.isSafeInteger(input.allocationSequence) || input.allocationSequence < 1))
    ) {
      throw new BadRequestException({ code: 'CAPACITY_RESERVATION_REQUEST_INVALID' });
    }
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }
}
