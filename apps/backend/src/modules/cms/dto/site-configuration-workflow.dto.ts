import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SiteConfigurationMediaAssociationDto } from './site-configuration.dto.js';

export class PreviewSiteConfigurationDto {
  @IsUUID()
  revisionId!: string;
}

export class PublishSiteConfigurationDto {
  @IsUUID()
  expectedRevisionId!: string;
}

export class UnpublishSiteConfigurationDto {
  @IsString()
  @MinLength(10)
  @MaxLength(240)
  reason!: string;
}

export class SaveSiteConfigurationDraftDto {
  @IsUUID()
  expectedRevisionId!: string;

  @IsObject()
  contentSnapshot!: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1)
  @ValidateNested({ each: true })
  @Type(() => SiteConfigurationMediaAssociationDto)
  mediaAssociations?: SiteConfigurationMediaAssociationDto[];
}
