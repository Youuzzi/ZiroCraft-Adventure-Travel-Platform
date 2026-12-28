import { IsDateString, IsString, MaxLength, MinLength } from "class-validator";

export class RecordParticipantPermitCodeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  hikingBookingCode!: string;

  @IsDateString()
  expectedUpdatedAt!: string;
}
