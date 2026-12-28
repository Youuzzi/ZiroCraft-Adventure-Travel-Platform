import { Type } from 'class-transformer';
import {
  IsArray,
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

export class CmsPageMediaAssociationDto {
  @IsUUID()
  mediaAssetId!: string;

  @IsIn(['HERO', 'SECTION_IMAGE', 'GALLERY_IMAGE', 'OG_IMAGE'])
  usageRole!: 'HERO' | 'SECTION_IMAGE' | 'GALLERY_IMAGE' | 'OG_IMAGE';

  @IsInt()
  @Min(0)
  sortOrder = 0;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  altText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string | null;
}

export class CreateCmsPageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsString()
  @Matches(/^(HOME|ABOUT|CONTACT|FAQ|POLICY|TEAM_DIRECTORY)$/)
  templateKey!: 'HOME' | 'ABOUT' | 'CONTACT' | 'FAQ' | 'POLICY' | 'TEAM_DIRECTORY';

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class UpdateCmsPageDraftDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedRevisionId!: string;

  @IsObject()
  contentSnapshot!: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CmsPageMediaAssociationDto)
  mediaAssociations?: CmsPageMediaAssociationDto[];
}

export class PublishCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedRevisionId!: string;
}

export class UnpublishCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedPublishedRevisionId!: string;
}

export class PreviewCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  revisionId!: string;
}
