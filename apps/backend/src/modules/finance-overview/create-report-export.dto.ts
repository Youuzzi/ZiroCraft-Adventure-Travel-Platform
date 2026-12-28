import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export const FINANCE_REPORT_EXPORT_KEYS = [
  'booking-value',
  'recognized-inflow',
  'outstanding-obligation',
  'refund-outflow',
  'exceptional-refund-cash-out',
  'payment-exception-return-cash-out',
  'recorded-expenses',
  'finance-adjustments',
  'payment-exception-queue',
  'reconciliation-status',
] as const;

export class CreateFinanceReportExportDto {
  @IsOptional() @IsString() @MaxLength(64) from?: string;
  @IsOptional() @IsString() @MaxLength(64) to?: string;
  @IsString() @MinLength(8) @MaxLength(500) reason!: string;
}
