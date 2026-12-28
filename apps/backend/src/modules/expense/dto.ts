import { IsDateString, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateExpenseDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expenseCategoryId!: string;

  @IsString()
  @Matches(/^[1-9]\d{0,11}$/)
  amount!: string;

  @IsDateString()
  occurredAt!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  description?: string;
}

export class VoidExpenseDto {
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
