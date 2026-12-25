import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class CompleteRefundPayoutAttemptDto {
  @IsIn(['SUCCEEDED', 'FAILED'])
  decision!: 'SUCCEEDED' | 'FAILED';

  @IsOptional()
  @IsString()
  @Matches(/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/)
  amount?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  payoutReference?: string;

  @IsOptional()
  @IsUUID()
  proofUploadIntentId?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/)
  paidAt?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9._-]{2,80}$/)
  failureCode?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  failureReason?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  verificationReference?: string;
}
