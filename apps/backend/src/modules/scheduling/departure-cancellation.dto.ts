import { Equals, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class CancelDepartureDto {
  @IsString()
  @Length(2, 40)
  @Matches(/^[A-Z][A-Z0-9_]*$/)
  reasonCategory!: string;

  @IsString()
  @Length(8, 500)
  reason!: string;

  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}

export class RecordDepartureCancellationVerificationDto {
  @IsString()
  @Matches(/^(OFFER_REPLACEMENT|FULL_REFUND|ACCEPT|DECLINE)$/)
  action!: 'OFFER_REPLACEMENT' | 'FULL_REFUND' | 'ACCEPT' | 'DECLINE';

  @IsOptional()
  @IsUUID()
  targetDepartureId?: string;

  @IsString()
  @Length(8, 240)
  reason!: string;

  @Equals(true)
  verified!: boolean;
}

export class OfferReplacementDepartureDto {
  @IsUUID()
  targetDepartureId!: string;

  @IsUUID()
  verificationId!: string;

  @IsString()
  @Length(8, 240)
  reason!: string;
}

export class RecordDepartureCancellationChoiceDto {
  @IsString()
  @Matches(/^(FULL_REFUND|ACCEPT|DECLINE)$/)
  choice!: 'FULL_REFUND' | 'ACCEPT' | 'DECLINE';

  @IsString()
  @Length(8, 240)
  reason!: string;

  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsUUID()
  verificationId!: string;
}
