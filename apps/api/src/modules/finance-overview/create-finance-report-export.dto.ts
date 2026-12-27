import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
export const FINANCE_REPORT_EXPORT_KEYS = ['booking-value','recognized-inflow','outstanding-obligation','refund-outflow','exceptional-refund-cash-out','payment-exception-return-cash-out','recorded-expenses','finance-adjustments','payment-exception-queue','reconciliation-status'] as const;
export class CreateFinanceReportExportDto {
  @IsIn(FINANCE_REPORT_EXPORT_KEYS)
  reportKey!: (typeof FINANCE_REPORT_EXPORT_KEYS)[number];
  @IsOptional() @IsString() @MaxLength(64) from?: string;
  @IsOptional() @IsString() @MaxLength(64) to?: string;
}
