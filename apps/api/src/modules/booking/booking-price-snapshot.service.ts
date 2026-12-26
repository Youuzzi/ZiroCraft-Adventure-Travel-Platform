import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import type { BookingPriceCalculation } from './booking-price-calculator.js';

type BookingSnapshotTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type CreatedSnapshotRow = { id: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MINOR_UNITS = 99_999_999_999_999n;

@Injectable()
export class BookingPriceSnapshotService {
  async create(
    tx: BookingSnapshotTransaction,
    bookingId: string,
    calculation: BookingPriceCalculation,
    sourceSnapshot?: Record<string, unknown>,
  ): Promise<{ priceSnapshotId: string; lineCount: number; addOnCount: number }> {
    this.validate(bookingId, calculation);
    const snapshotData = JSON.stringify({
      schemaVersion: 1,
      calculation,
      ...(sourceSnapshot ? { sourceSnapshot } : {}),
    });
    if (typeof snapshotData !== 'string') {
      throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_INVALID' });
    }

    const snapshots = await tx.$queryRawUnsafe<CreatedSnapshotRow[]>(
      'INSERT INTO booking_price_snapshots (' +
        'booking_id, currency, subtotal, discount_total, fee_total, tax_total, grand_total, snapshot_data' +
        ') VALUES ($1::uuid, $2, $3::numeric, $4::numeric, $5::numeric, $6::numeric, $7::numeric, $8::jsonb) ' +
        'RETURNING id::text AS id',
      bookingId,
      calculation.currency,
      calculation.subtotal,
      calculation.discountTotal,
      calculation.feeTotal,
      calculation.taxTotal,
      calculation.grandTotal,
      snapshotData,
    );
    const snapshot = snapshots[0];
    if (!snapshot) {
      throw new InternalServerErrorException({ code: 'BOOKING_PRICE_SNAPSHOT_CREATE_FAILED' });
    }

    for (const line of calculation.lines) {
      await tx.$queryRawUnsafe(
        'INSERT INTO booking_price_snapshot_lines (' +
          'price_snapshot_id, booking_id, participant_id, allocation_scope, line_type, ' +
          'source_reference_id, description, quantity, unit_amount, line_total' +
          ') VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid, $7, $8::numeric, $9::numeric, $10::numeric)',
        snapshot.id,
        bookingId,
        line.participantId,
        line.allocationScope,
        line.lineType,
        line.sourceReferenceId,
        line.description,
        line.quantity,
        line.unitAmount,
        line.lineTotal,
      );
    }

    for (const addOn of calculation.addOns) {
      await tx.$queryRawUnsafe(
        'INSERT INTO booking_add_ons (' +
          'booking_id, add_on_id, description_snapshot, quantity, unit_amount, line_total, currency' +
          ') VALUES ($1::uuid, $2::uuid, $3, $4::integer, $5::numeric, $6::numeric, $7)',
        bookingId,
        addOn.addOnId,
        addOn.name,
        addOn.quantity,
        addOn.unitAmount,
        addOn.subtotal,
        addOn.currency,
      );
    }

    return {
      priceSnapshotId: snapshot.id,
      lineCount: calculation.lines.length,
      addOnCount: calculation.addOns.length,
    };
  }

  private validate(bookingId: string, calculation: BookingPriceCalculation): void {
    if (
      !UUID_PATTERN.test(bookingId) ||
      !calculation ||
      !/^[A-Z]{3}$/.test(calculation.currency) ||
      !Number.isSafeInteger(calculation.participantCount) ||
      calculation.participantCount < 1 ||
      !Array.isArray(calculation.lines) ||
      calculation.lines.length === 0 ||
      !Array.isArray(calculation.addOns)
    ) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_INVALID' });
    }

    const participantIds = new Set<string>();
    let lineTotal = 0n;
    for (const line of calculation.lines) {
      if (
        !['PACKAGE', 'MEETING_POINT', 'ADD_ON'].includes(line.lineType) ||
        !['PARTICIPANT', 'BOOKING_SHARED'].includes(line.allocationScope) ||
        !UUID_PATTERN.test(line.sourceReferenceId) ||
        !line.description.trim() ||
        line.description.length > 500 ||
        !/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,3})?$/.test(line.quantity) ||
        !this.isMoney(line.unitAmount) ||
        !this.isMoney(line.lineTotal)
      ) {
        throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_LINE_INVALID' });
      }
      if (line.allocationScope === 'PARTICIPANT') {
        if (!line.participantId || !UUID_PATTERN.test(line.participantId)) {
          throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_PARTICIPANT_INVALID' });
        }
        participantIds.add(line.participantId);
      } else if (line.participantId !== null) {
        throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_ALLOCATION_INVALID' });
      }
      if (line.lineType === 'ADD_ON' && line.allocationScope !== 'BOOKING_SHARED') {
        throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_ALLOCATION_INVALID' });
      }
      lineTotal += this.toMinorUnits(line.lineTotal);
    }

    if (
      participantIds.size !== calculation.participantCount ||
      lineTotal !== this.toMinorUnits(calculation.subtotal)
    ) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_TOTAL_INVALID' });
    }

    const subtotal = this.toMinorUnits(calculation.subtotal);
    const discount = this.toMinorUnits(calculation.discountTotal);
    const fee = this.toMinorUnits(calculation.feeTotal);
    const tax = this.toMinorUnits(calculation.taxTotal);
    const grandTotal = this.toMinorUnits(calculation.grandTotal);
    if (subtotal - discount + fee + tax !== grandTotal) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_TOTAL_INVALID' });
    }

    const addOnIds = new Set<string>();
    for (const addOn of calculation.addOns) {
      if (
        !UUID_PATTERN.test(addOn.addOnId) ||
        !UUID_PATTERN.test(addOn.productAddOnId) ||
        !addOn.name.trim() ||
        addOn.name.length > 240 ||
        !['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'].includes(addOn.pricingUnit) ||
        !Number.isSafeInteger(addOn.quantity) ||
        addOn.quantity < 1 ||
        addOn.currency !== calculation.currency ||
        !this.isMoney(addOn.unitAmount) ||
        !this.isMoney(addOn.subtotal) ||
        this.toMinorUnits(addOn.unitAmount) * BigInt(addOn.quantity) !== this.toMinorUnits(addOn.subtotal) ||
        addOnIds.has(addOn.addOnId)
      ) {
        throw new BadRequestException({ code: 'BOOKING_PRICE_SNAPSHOT_ADD_ON_INVALID' });
      }
      addOnIds.add(addOn.addOnId);
    }
  }

  private isMoney(value: string): boolean {
    try {
      return this.toMinorUnits(value) <= MAX_MINOR_UNITS;
    } catch {
      return false;
    }
  }

  private toMinorUnits(value: string): bigint {
    const match = /^([0-9]+)(?:\.([0-9]{1,2}))?$/.exec(value);
    if (!match) throw new BadRequestException({ code: 'BOOKING_PRICE_AMOUNT_INVALID' });
    const amount = BigInt(match[1]!) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
    if (amount > MAX_MINOR_UNITS) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_AMOUNT_EXCEEDS_LIMIT' });
    }
    return amount;
  }
}
