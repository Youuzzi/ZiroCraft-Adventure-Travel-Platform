import { IsDateString, IsString, Length, Matches, MaxLength, MinLength, IsUUID } from 'class-validator';

export class CreateRefundPayoutExceptionDto {
  @IsUUID()
  payoutAttemptId!: string;

  @IsString()
  @Length(2, 80)
  @Matches(/^[A-Za-z0-9._-]+$/)
  externalProvider!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  settlementAccountReference!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  externalTransferReference!: string;

  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/)
  amount!: string;

  @IsString()
  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsDateString()
  transferredAt!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
