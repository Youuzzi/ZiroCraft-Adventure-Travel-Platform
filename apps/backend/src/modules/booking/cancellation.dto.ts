import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBookingCancellationRequestDto {
  @IsIn(['BOOKING', 'PARTICIPANT'])
  scopeType!: 'BOOKING' | 'PARTICIPANT';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  participantReference?: string;

  @IsIn(['CUSTOMER'])
  requestedByType!: 'CUSTOMER';

  @IsDateString()
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/i)
  requestReceivedAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  reasonCategory?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason?: string;
}

export type BookingCancellationRequestFilters = {
  scopeType?: string;
  participantReference?: string;
};

export class ReviewBookingCancellationRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  decisionReason!: string;
}
