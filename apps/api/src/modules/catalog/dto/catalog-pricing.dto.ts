import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsInt, IsISO8601, IsOptional,
  IsString, IsUUID, Matches, Min, ValidateNested,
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
