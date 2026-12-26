import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateRefundPayoutAttemptDto {
  @IsString()
  @Matches(/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/)
  intendedAmount!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  externalReference!: string;
}
