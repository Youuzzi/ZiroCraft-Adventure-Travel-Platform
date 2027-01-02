import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class RejectRefundPayoutExceptionDto {
  @IsUUID()
  proofUploadIntentId!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
