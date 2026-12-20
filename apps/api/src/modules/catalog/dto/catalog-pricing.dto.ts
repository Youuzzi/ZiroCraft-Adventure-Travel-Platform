import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsInt, IsISO8601, IsOptional,
  IsString, IsUUID, Matches, Min, ValidateNested,
} from 'class-validator';

const amountPattern = /^(0|[1-9][0-9]{0,11})(\\.[0-9]{1,2})?$/;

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
