import { IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, MinLength } from 'class-validator';

export const FINANCE_ADJUSTMENT_REFERENCE_TYPES = [
  'BOOKING',
  'PAYMENT_TRANSACTION',
  'REFUND',
  'REFUND_PAYOUT',
  'EXPENSE',
  'PAYMENT_EXCEPTION',
  'RECONCILIATION_RECORD',
] as const;

export class CreateFinanceAdjustmentDto {
  @IsOptional()
  @IsString()
  @IsIn([...FINANCE_ADJUSTMENT_REFERENCE_TYPES])
  @MaxLength(40)
  referenceType?: string;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,12}(\.\d{1,2})?$/)
  amount?: string;

  @IsOptional()
  @IsString()
  @IsIn(['IDR'])
  currency?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsUUID()
  reversalOfAdjustmentId?: string;
}
