import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional,
  IsString, IsUrl, IsUUID, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

const amountPattern = /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/;

export class CreatePricePackageTierDto {
  @IsInt()
  @Min(1)
  minParticipants!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxParticipants?: number | null;

  @IsString()
  @Matches(amountPattern)
  baseAmount!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

export class UpdatePricePackageTierDto extends CreatePricePackageTierDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}

export class ReplacePackageInclusionItemDto {
  @IsString()
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsBoolean()
  isActive!: boolean;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReplacePackageInclusionsDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReplacePackageInclusionItemDto)
  items!: ReplacePackageInclusionItemDto[];
}

export class ReplacePackageExclusionItemDto {
  @IsString()
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsBoolean()
  isActive!: boolean;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReplacePackageExclusionsDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReplacePackageExclusionItemDto)
  items!: ReplacePackageExclusionItemDto[];
}

export class ReplaceProductAddOnEligibilityItemDto {
  @IsUUID()
  pricePackageId!: string;

  @IsUUID()
  departureId!: string;

  @IsBoolean()
  isAvailable!: boolean;
}

export class ReplaceProductAddOnEligibilityDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReplaceProductAddOnEligibilityItemDto)
  items!: ReplaceProductAddOnEligibilityItemDto[];
}

export class CreatePricePackageDto {
  @IsIn(['A', 'B', 'C'])
  code!: 'A' | 'B' | 'C';

  @IsString()
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsString()
  terms?: string | null;

  @IsInt()
  @Min(1)
  minParticipants!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxParticipants?: number | null;

  @IsString()
  @Matches(amountPattern)
  baseAmount!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsISO8601({ strict: true })
  validFrom!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  validUntil?: string | null;
}

export class UpdatePricePackageDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsString()
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsString()
  terms?: string | null;

  @IsBoolean()
  isPublic!: boolean;

  @IsBoolean()
  isActive!: boolean;

  @IsISO8601({ strict: true })
  validFrom!: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  validUntil?: string | null;
}

export class CreateMeetingPointDto {
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,39}$/)
  code!: string;

  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsString()
  @MaxLength(500)
  address!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  mapUrl?: string | null;

  @IsOptional()
  @IsString()
  meetingInstructions?: string | null;
}

export class UpdateMeetingPointDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsString()
  @MaxLength(500)
  address!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 7 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  mapUrl?: string | null;

  @IsOptional()
  @IsString()
  meetingInstructions?: string | null;

  @IsBoolean()
  isActive!: boolean;
}

export class CreateAddOnDto {
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{1,39}$/)
  code!: string;

  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsIn(['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'])
  pricingUnit!: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';

  @IsString()
  @Matches(amountPattern)
  baseAmount!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

export class UpdateAddOnDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsIn(['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'])
  pricingUnit!: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';

  @IsString()
  @Matches(amountPattern)
  baseAmount!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsBoolean()
  isActive!: boolean;
}

export class ReplacePackageMeetingPointPriceItemDto {
  @IsUUID()
  meetingPointId!: string;

  @IsString()
  @Matches(amountPattern)
  additionalFeePerParticipant!: string;

  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

export class ReplacePackageMeetingPointPricesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReplacePackageMeetingPointPriceItemDto)
  items!: ReplacePackageMeetingPointPriceItemDto[];
}

export class ReplaceProductAddOnItemDto {
  @IsUUID()
  addOnId!: string;

  @IsBoolean()
  isAvailable!: boolean;

  @IsInt()
  @Min(0)
  minQuantity!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxQuantity?: number | null;
}

export class ReplaceProductAddOnsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReplaceProductAddOnItemDto)
  items!: ReplaceProductAddOnItemDto[];
}
