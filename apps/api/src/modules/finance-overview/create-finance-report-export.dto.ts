import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateFinanceReportExportDto {
  @IsOptional() @IsString() @MaxLength(64) from?: string;
  @IsOptional() @IsString() @MaxLength(64) to?: string;
  @IsString() @MinLength(8) @MaxLength(500) reason!: string;
}
