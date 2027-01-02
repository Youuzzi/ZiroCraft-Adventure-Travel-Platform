import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsDefined,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const phonePattern = /^(?:\+62|0)[0-9]{8,13}$/;
const nikPattern = /^[0-9]{16}$/;

/** Immutable NUN V1 Booker attestation covering WNI eligibility and the submitted group data. */
export const BOOKER_ATTESTATION_VERSION = 'NUN_WNI_GROUP_DATA_V1' as const;

export class CreateBookingBookerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  fullName!: string;

  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @Matches(phonePattern)
  phone!: string;
}

export class CreateBookingEmergencyContactDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  relationship!: string;

  @IsString()
  @Matches(phonePattern)
  phone!: string;
}

export class CreateBookingParticipantDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  fullName!: string;

  @IsDateString({ strict: true })
  dateOfBirth!: string;

  @IsString()
  @Matches(nikPattern)
  nik!: string;

  @IsIn(['MALE', 'FEMALE'])
  gender!: 'MALE' | 'FEMALE';

  @IsString()
  @Matches(phonePattern)
  phone!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(2000)
  registeredAddress?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  hikingBookingCode?: string | null;

  @IsUUID('4')
  checkoutParticipantSlotId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  healthNotes?: string | null;

  @IsDefined()
  @ValidateNested()
  @Type(() => CreateBookingEmergencyContactDto)
  emergencyContact!: CreateBookingEmergencyContactDto;
}

export class CreateBookingAddOnDto {
  @IsUUID('4')
  addOnId!: string;

  @IsInt()
  @Min(0)
  quantity!: number;
}

export class CreateBookingDto {
  @IsUUID('4') travelProductId!: string;
  @IsUUID('4') departureId!: string;
  @IsUUID('4') pricePackageId!: string;
  @IsUUID('4') meetingPointId!: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => CreateBookingBookerDto)
  booker!: CreateBookingBookerDto;

  @IsInt()
  @Min(1)
  participantCount!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateBookingParticipantDto)
  participants!: CreateBookingParticipantDto[];

  @IsIn([BOOKER_ATTESTATION_VERSION])
  bookerAttestationVersion!: typeof BOOKER_ATTESTATION_VERSION;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateBookingAddOnDto)
  addOns?: CreateBookingAddOnDto[];

  @IsIn(['FULL', 'DEPOSIT_AND_BALANCE'])
  paymentPlan!: 'FULL' | 'DEPOSIT_AND_BALANCE';
}

/** Destination-specific address policy is authoritative from the published Departure snapshot. */
export function assertParticipantAddressRequirement(
  dto: CreateBookingDto,
  required: boolean,
): void {
  if (!required) return;
  if (
    dto.participants.some(
      (participant) =>
        typeof participant.registeredAddress !== 'string' ||
        participant.registeredAddress.trim().length < 8,
    )
  ) {
    throw new BadRequestException({ code: 'BOOKING_REGISTERED_ADDRESS_REQUIRED' });
  }
}

/** Cross-field invariants for immutable checkout slots and optional Add-on selection. */
export function assertCreateBookingPayload(dto: CreateBookingDto): void {
  if (
    dto.bookerAttestationVersion !== BOOKER_ATTESTATION_VERSION ||
    !Number.isSafeInteger(dto.participantCount) ||
    dto.participantCount < 1 ||
    !Array.isArray(dto.participants) ||
    dto.participants.length !== dto.participantCount
  ) {
    throw new BadRequestException({ code: 'BOOKING_PARTICIPANT_COUNT_OR_ATTESTATION_INVALID' });
  }

  const slotIds = dto.participants.map((participant) => participant.checkoutParticipantSlotId);
  if (new Set(slotIds).size !== slotIds.length) {
    throw new BadRequestException({ code: 'BOOKING_CHECKOUT_SLOT_DUPLICATE' });
  }

  const addOnIds = (dto.addOns ?? []).map((addOn) => addOn.addOnId);
  if (new Set(addOnIds).size !== addOnIds.length) {
    throw new BadRequestException({ code: 'BOOKING_ADD_ON_DUPLICATE' });
  }
}
