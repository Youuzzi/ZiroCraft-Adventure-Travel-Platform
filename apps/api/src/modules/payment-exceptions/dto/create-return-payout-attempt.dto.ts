import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateReturnPayoutAttemptDto {
  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  intendedAmount!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
