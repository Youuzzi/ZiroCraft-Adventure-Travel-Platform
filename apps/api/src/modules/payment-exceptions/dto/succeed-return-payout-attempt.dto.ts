import { IsDateString, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class SucceedReturnPayoutAttemptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  payoutReference!: string;

  @IsUUID()
  uploadIntentId!: string;

  @IsDateString()
  paidAt!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
