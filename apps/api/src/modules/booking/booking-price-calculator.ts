import { BadRequestException, Injectable } from '@nestjs/common';

export type BookingAddOnPricingUnit =
  | 'PER_PARTICIPANT'
  | 'PER_BOOKING'
  | 'PER_UNIT'
  | 'PER_GUIDE';

export type BookingPriceParticipant = { id: string };

export type BookingPriceTier = {
  id: string;
  name: string;
  unitAmount: string;
  currency: string;
};

export type BookingPriceMeetingPoint = {
  id: string;
  name: string;
  feePerParticipant: string;
  currency: string;
};

export type BookingPriceAddOn = {
  addOnId: string;
  productAddOnId: string;
  name: string;
  pricingUnit: BookingAddOnPricingUnit;
  quantity: number;
  unitAmount: string;
  currency: string;
  minQuantity: number;
  maxQuantity: number | null;
};

export type BookingPriceLine = {
  lineType: 'PACKAGE' | 'MEETING_POINT' | 'ADD_ON';
  sourceReferenceId: string;
  description: string;
  allocationScope: 'PARTICIPANT' | 'BOOKING_SHARED';
  participantId: string | null;
  quantity: string;
  unitAmount: string;
  lineTotal: string;
};

export type BookingAddOnSnapshot = {
  addOnId: string;
  productAddOnId: string;
  name: string;
  pricingUnit: BookingAddOnPricingUnit;
  quantity: number;
  unitAmount: string;
  currency: string;
  subtotal: string;
};

export type BookingPriceCalculation = {
  currency: string;
  participantCount: number;
  lines: BookingPriceLine[];
  addOns: BookingAddOnSnapshot[];
  subtotal: string;
  discountTotal: string;
  feeTotal: string;
  taxTotal: string;
  grandTotal: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_MINOR_UNITS = 99_999_999_999_999n;

@Injectable()
export class BookingPriceCalculator {
  calculate(input: {
    participants: BookingPriceParticipant[];
    packageTier: BookingPriceTier;
    meetingPoint: BookingPriceMeetingPoint;
    addOns?: BookingPriceAddOn[];
  }): BookingPriceCalculation {
    this.validateBaseInput(input);
    const currency = input.packageTier.currency;
    const packageAmount = this.toMinorUnits(input.packageTier.unitAmount);
    const meetingPointAmount = this.toMinorUnits(input.meetingPoint.feePerParticipant);
    const participantCount = input.participants.length;
    const lines: BookingPriceLine[] = [];
    const addOnSnapshots: BookingAddOnSnapshot[] = [];
    let total = 0n;

    for (const participant of input.participants) {
      lines.push({
        lineType: 'PACKAGE',
        sourceReferenceId: input.packageTier.id,
        description: 'Harga paket ' + input.packageTier.name,
        allocationScope: 'PARTICIPANT',
        participantId: participant.id,
        quantity: '1.000',
        unitAmount: this.formatMoney(packageAmount),
        lineTotal: this.formatMoney(packageAmount),
      });
      lines.push({
        lineType: 'MEETING_POINT',
        sourceReferenceId: input.meetingPoint.id,
        description: 'Biaya Meeting Point ' + input.meetingPoint.name,
        allocationScope: 'PARTICIPANT',
        participantId: participant.id,
        quantity: '1.000',
        unitAmount: this.formatMoney(meetingPointAmount),
        lineTotal: this.formatMoney(meetingPointAmount),
      });
      total += packageAmount + meetingPointAmount;
    }

    const seenAddOnIds = new Set<string>();
    for (const addOn of input.addOns ?? []) {
      this.validateAddOn(addOn, participantCount, currency);
      if (seenAddOnIds.has(addOn.addOnId)) {
        throw new BadRequestException({ code: 'BOOKING_ADD_ON_DUPLICATE' });
      }
      seenAddOnIds.add(addOn.addOnId);
      if (addOn.quantity === 0) continue;

      const unitAmount = this.toMinorUnits(addOn.unitAmount);
      const lineTotal = unitAmount * BigInt(addOn.quantity);
      total += lineTotal;
      const formattedUnitAmount = this.formatMoney(unitAmount);
      const formattedLineTotal = this.formatMoney(lineTotal);

      lines.push({
        lineType: 'ADD_ON',
        sourceReferenceId: addOn.addOnId,
        description: addOn.name,
        allocationScope: 'BOOKING_SHARED',
        participantId: null,
        quantity: addOn.quantity.toFixed(3),
        unitAmount: formattedUnitAmount,
        lineTotal: formattedLineTotal,
      });
      addOnSnapshots.push({
        addOnId: addOn.addOnId,
        productAddOnId: addOn.productAddOnId,
        name: addOn.name,
        pricingUnit: addOn.pricingUnit,
        quantity: addOn.quantity,
        unitAmount: formattedUnitAmount,
        currency,
        subtotal: formattedLineTotal,
      });
    }

    if (total > MAX_MINOR_UNITS) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_TOTAL_EXCEEDS_LIMIT' });
    }

    const subtotal = this.formatMoney(total);
    return {
      currency,
      participantCount,
      lines,
      addOns: addOnSnapshots,
      subtotal,
      discountTotal: '0.00',
      feeTotal: '0.00',
      taxTotal: '0.00',
      grandTotal: subtotal,
    };
  }

  private validateBaseInput(input: {
    participants: BookingPriceParticipant[];
    packageTier: BookingPriceTier;
    meetingPoint: BookingPriceMeetingPoint;
    addOns?: BookingPriceAddOn[];
  }): void {
    if (
      !Array.isArray(input.participants) ||
      input.participants.length === 0 ||
      input.participants.some(participant => !UUID_PATTERN.test(participant.id)) ||
      new Set(input.participants.map(participant => participant.id)).size !== input.participants.length ||
      !UUID_PATTERN.test(input.packageTier.id) ||
      !input.packageTier.name.trim() ||
      !UUID_PATTERN.test(input.meetingPoint.id) ||
      !input.meetingPoint.name.trim() ||
      !/^[A-Z]{3}$/.test(input.packageTier.currency) ||
      input.meetingPoint.currency !== input.packageTier.currency
    ) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_INPUT_INVALID' });
    }
    this.toMinorUnits(input.packageTier.unitAmount);
    this.toMinorUnits(input.meetingPoint.feePerParticipant);
  }

  private validateAddOn(
    addOn: BookingPriceAddOn,
    participantCount: number,
    currency: string,
  ): void {
    if (
      !UUID_PATTERN.test(addOn.addOnId) ||
      !UUID_PATTERN.test(addOn.productAddOnId) ||
      !addOn.name.trim() ||
      addOn.currency !== currency ||
      !['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'].includes(addOn.pricingUnit) ||
      !Number.isSafeInteger(addOn.quantity) ||
      addOn.quantity < 0
    ) {
      throw new BadRequestException({ code: 'BOOKING_ADD_ON_INPUT_INVALID' });
    }
    this.toMinorUnits(addOn.unitAmount);

    if (addOn.quantity === 0) return;
    if (addOn.pricingUnit === 'PER_PARTICIPANT' && addOn.quantity > participantCount) {
      throw new BadRequestException({ code: 'BOOKING_ADD_ON_QUANTITY_INVALID' });
    }
    if (addOn.pricingUnit === 'PER_BOOKING' && addOn.quantity !== 1) {
      throw new BadRequestException({ code: 'BOOKING_ADD_ON_QUANTITY_INVALID' });
    }
    if (addOn.pricingUnit === 'PER_UNIT' || addOn.pricingUnit === 'PER_GUIDE') {
      if (
        !Number.isSafeInteger(addOn.minQuantity) ||
        addOn.minQuantity < 0 ||
        (addOn.maxQuantity !== null && (
          !Number.isSafeInteger(addOn.maxQuantity) ||
          addOn.maxQuantity < addOn.minQuantity
        )) ||
        addOn.quantity < addOn.minQuantity ||
        (addOn.maxQuantity !== null && addOn.quantity > addOn.maxQuantity)
      ) {
        throw new BadRequestException({ code: 'BOOKING_ADD_ON_QUANTITY_INVALID' });
      }
    }
  }

  private toMinorUnits(value: string): bigint {
    const match = /^([0-9]+)(?:\.00)?$/.exec(value);
    if (!match) throw new BadRequestException({ code: 'BOOKING_PRICE_AMOUNT_INVALID' });
    const amount = BigInt(match[1]!) * 100n;
    if (amount > MAX_MINOR_UNITS) {
      throw new BadRequestException({ code: 'BOOKING_PRICE_AMOUNT_EXCEEDS_LIMIT' });
    }
    return amount;
  }

  private formatMoney(value: bigint): string {
    if (value % 100n !== 0n) throw new BadRequestException({ code: 'BOOKING_PRICE_AMOUNT_NOT_WHOLE_RUPIAH' });
    return (value / 100n).toString();
  }
}
