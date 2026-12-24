import { IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CreateParticipantRefundDto {
  @IsString()
  @Length(1, 40)
  participantReference!: string;

  @IsUUID()
  bookingCancellationRequestId!: string;

  @IsString()
  @Length(8, 240)
  reason!: string;
}
