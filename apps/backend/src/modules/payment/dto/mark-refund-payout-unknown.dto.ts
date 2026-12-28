import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class MarkRefundPayoutUnknownDto {
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  providerReference?: string;
}
