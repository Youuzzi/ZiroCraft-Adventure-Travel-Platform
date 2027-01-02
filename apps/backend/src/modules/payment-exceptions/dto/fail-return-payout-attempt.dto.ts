import { IsString, MaxLength, MinLength } from 'class-validator';

export class FailReturnPayoutAttemptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  failureCode!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  failureReason!: string;
}
