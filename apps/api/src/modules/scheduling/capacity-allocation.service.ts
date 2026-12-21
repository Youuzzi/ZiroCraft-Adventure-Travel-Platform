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
      'WITH reserved_departure AS ('
        + ' UPDATE departures '
        + ' SET capacity_allocated = capacity_allocated + $4::integer '
        + ' WHERE id = $1::uuid '
        + ' AND status = \'PUBLISHED\' '
        + ' AND capacity_unit = $3 '
        + ' AND booking_opens_at <= clock_timestamp() '
        + ' AND booking_closes_at > clock_timestamp() '
        + ' AND starts_at > clock_timestamp() '
        + ' AND capacity_total - capacity_allocated >= $4::integer '
        + ' RETURNING id'
        + ') '
        + 'INSERT INTO capacity_allocations ('
        + ' departure_id, booking_id, allocation_sequence, capacity_units, participant_count, status, allocated_at'
        + ') '
        + 'SELECT id, $2::uuid, $5::integer, $4::integer, $6::integer, \'ACTIVE\', clock_timestamp() '
        + 'FROM reserved_departure '
        + 'RETURNING id::text AS allocation_id',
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

    const allocations = await tx.$queryRawUnsafe<Array<{ capacity_units: number }>>(
      'UPDATE capacity_allocations '
        + 'SET status = \'RELEASED\', released_at = clock_timestamp() '
        + 'WHERE departure_id = $1::uuid AND booking_id = $2::uuid '
        + 'AND allocation_sequence = $3::integer AND status = \'ACTIVE\' '
        + 'RETURNING capacity_units',
      input.departureId,
      input.bookingId,
      input.allocationSequence,
    );
    if (!allocations[0]) return { released: false, capacityUnits: 0 };

    const capacityUnits = allocations[0].capacity_units;
    const updated = await tx.$queryRawUnsafe<CapacityRow[]>(
      'UPDATE departures '
        + 'SET capacity_allocated = capacity_allocated - $2::integer '
        + 'WHERE id = $1::uuid AND capacity_allocated >= $2::integer '
        + 'RETURNING id::text AS id',
      input.departureId,
      capacityUnits,
    );
    if (!updated[0]) {
      throw new InternalServerErrorException({ code: 'CAPACITY_COUNTER_INVARIANT_VIOLATION' });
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
