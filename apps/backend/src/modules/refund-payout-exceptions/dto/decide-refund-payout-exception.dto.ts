import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class DecideRefundPayoutExceptionDto {
  @IsUUID()
  proofUploadIntentId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  verificationReference!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
