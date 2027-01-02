import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class RescheduleSpecialApprovalDto {
  @IsBoolean()
  approved!: boolean;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  approvalReason!: string;
}

export class CreateBookingRescheduleDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  participantReferences!: string[];

  @IsUUID('4')
  targetDepartureId!: string;

  @IsDateString()
  requestReceivedAt!: string;

  @Equals(true)
  requesterVerified!: true;

  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RescheduleSpecialApprovalDto)
  specialApproval?: RescheduleSpecialApprovalDto;
}
