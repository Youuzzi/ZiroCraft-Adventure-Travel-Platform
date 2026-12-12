import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidExpenseDto {
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
