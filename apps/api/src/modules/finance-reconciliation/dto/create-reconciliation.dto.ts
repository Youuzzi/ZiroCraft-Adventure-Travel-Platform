import { IsDateString, IsIn, IsString, IsUUID, Length, MaxLength, MinLength, Matches } from 'class-validator';

export const RECONCILIATION_SOURCE_TYPES = [
  'PAYMENT_TRANSACTION', 'REFUND_PAYOUT', 'REFUND_PAYOUT_EXCEPTION', 'PAYMENT_EXCEPTION_RETURN',
] as const;

export class CreateReconciliationDto {
  @IsIn(RECONCILIATION_SOURCE_TYPES)
  sourceType!: (typeof RECONCILIATION_SOURCE_TYPES)[number];

  @IsUUID()
  sourceId!: string;

  @IsString()
  @Length(2, 80)
  @Matches(/^[A-Za-z0-9._-]+$/)
  statementProvider!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  settlementAccountReference!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  statementLineReference!: string;

  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  reconciledAmount!: string;

  @IsString()
  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsDateString()
  reconciledAt!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  referenceNote!: string;
}
