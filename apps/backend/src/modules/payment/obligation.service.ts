import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';

export type PaymentPlan = 'FULL' | 'DEPOSIT_AND_BALANCE';

type PaymentTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type CreatedObligationRow = { id: string };
const MAX_WHOLE_RUPIAH = 999_999_999_999n;

export type CreatePaymentObligationInput = {
  bookingId: string;
  obligationCode: string;
  currency: string;
  amountDue: string;
  paymentPlan: PaymentPlan;
  depositAmount: string | null;
  balanceDueAt: Date | null;
};

@Injectable()
export class PaymentObligationService {
  async create(
    tx: PaymentTransaction,
    input: CreatePaymentObligationInput,
  ): Promise<{ paymentObligationId: string }> {
    this.validate(input);

    const rows = await tx.$queryRawUnsafe<CreatedObligationRow[]>(
      'INSERT INTO payment_obligations (' +
        'booking_id, obligation_code, currency, amount_due, payment_plan, ' +
        'deposit_amount, deposit_due_at, balance_due_at, status' +
        ') VALUES (' +
        "$1::uuid, $2, $3, $4::numeric, $5, $6::numeric, NULL, $7::timestamptz, 'UNPAID'" +
        ') RETURNING id::text AS id',
      input.bookingId,
      input.obligationCode,
      input.currency,
      input.amountDue,
      input.paymentPlan,
      input.depositAmount,
      input.balanceDueAt,
    );

    if (!rows[0]) {
      throw new InternalServerErrorException({ code: 'PAYMENT_OBLIGATION_CREATE_FAILED' });
    }
    return { paymentObligationId: rows[0].id };
  }

  private validate(input: CreatePaymentObligationInput): void {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.bookingId,
      ) ||
      !input.obligationCode.trim() ||
      input.obligationCode.length > 64 ||
      input.currency !== 'IDR' ||
      !['FULL', 'DEPOSIT_AND_BALANCE'].includes(input.paymentPlan) ||
      !this.isValidDate(input.balanceDueAt)
    ) {
      throw new BadRequestException({ code: 'PAYMENT_OBLIGATION_INPUT_INVALID' });
    }

    const amountDue = this.toMinorUnits(input.amountDue);
    if (amountDue <= 0n) {
      throw new BadRequestException({ code: 'PAYMENT_OBLIGATION_AMOUNT_INVALID' });
    }

    if (input.paymentPlan === 'FULL') {
      if (input.depositAmount !== null || input.balanceDueAt !== null) {
        throw new BadRequestException({ code: 'PAYMENT_OBLIGATION_FULL_PLAN_INVALID' });
      }
      return;
    }

    if (
      input.depositAmount === null ||
      input.balanceDueAt === null ||
      this.toMinorUnits(input.depositAmount) !== ((amountDue / 100n + 1n) / 2n) * 100n
    ) {
      throw new BadRequestException({ code: 'PAYMENT_DEPOSIT_MUST_EQUAL_50_PERCENT' });
    }
  }

  private toMinorUnits(value: string): bigint {
    const match = /^(0|[1-9][0-9]{0,11})(?:\.00)?$/.exec(value);
    if (!match) throw new BadRequestException({ code: 'PAYMENT_AMOUNT_FORMAT_INVALID' });
    const rupiah = BigInt(match[1]!);
    if (rupiah > MAX_WHOLE_RUPIAH)
      throw new BadRequestException({ code: 'PAYMENT_AMOUNT_FORMAT_INVALID' });
    return rupiah * 100n;
  }

  private isValidDate(value: Date | null): boolean {
    return value === null || (value instanceof Date && Number.isFinite(value.getTime()));
  }
}
