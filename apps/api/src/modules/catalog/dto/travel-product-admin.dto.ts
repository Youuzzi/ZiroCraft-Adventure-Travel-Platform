import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, ValidateNested } from 'class-validator';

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
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TravelProductMediaAssociationDto)
  mediaAssociations!: TravelProductMediaAssociationDto[];
}
