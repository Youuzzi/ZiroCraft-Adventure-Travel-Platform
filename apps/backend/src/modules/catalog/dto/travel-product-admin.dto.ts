import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const slugPattern = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

export class CreateTravelProductDto {
  @IsString()
  @Matches(slugPattern)
  @MaxLength(180)
  slug!: string;

  @IsIn(['OPEN_TRIP', 'PRIVATE_TRIP'])
  participationType!: 'OPEN_TRIP' | 'PRIVATE_TRIP';

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class SetTravelProductAvailabilityDto {
  @IsIn(['ON', 'OFF'])
  status!: 'ON' | 'OFF';

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}

export class UpdateTravelProductDraftDto {
  @IsUUID()
  expectedRevisionId!: string;

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class ReviewTravelProductRevisionDto {
  @IsUUID()
  revisionId!: string;
}

export class TravelProductMediaAssociationDto {
  @IsUUID()
  mediaAssetId!: string;

  @IsIn(['COVER', 'GALLERY'])
  usageRole!: 'COVER' | 'GALLERY';

  @IsInt()
  @Min(0)
  sortOrder!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  altText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string | null;
}

export class ReplaceTravelProductMediaDto {
  @IsUUID()
  expectedRevisionId!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TravelProductMediaAssociationDto)
  mediaAssociations!: TravelProductMediaAssociationDto[];
}

export class ReplaceProductDestinationsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  destinationIds!: string[];
}

export class ReplaceProductExperienceCategoriesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  experienceCategoryIds!: string[];
}

export class ProductFacilityInputDto {
  @IsString()
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsBoolean()
  isIncluded!: boolean;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReplaceProductFacilitiesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ProductFacilityInputDto)
  items!: ProductFacilityInputDto[];
}

export class ProductRequirementInputDto {
  @IsString()
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsBoolean()
  isMandatory!: boolean;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReplaceProductRequirementsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ProductRequirementInputDto)
  items!: ProductRequirementInputDto[];
}

export class ProductSafetyNoticeInputDto {
  @IsString()
  @MaxLength(180)
  title!: string;

  @IsString()
  @MaxLength(5000)
  content!: string;

  @IsIn(['INFO', 'WARNING', 'CRITICAL'])
  severity!: 'INFO' | 'WARNING' | 'CRITICAL';

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class ReplaceProductSafetyNoticesDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductSafetyNoticeInputDto)
  items!: ProductSafetyNoticeInputDto[];
}

export class PreviewTravelProductRevisionDto {
  @IsUUID()
  revisionId!: string;
}

export class PublishTravelProductRevisionDto {
  @IsUUID()
  expectedRevisionId!: string;
}

export class UnpublishTravelProductDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}
