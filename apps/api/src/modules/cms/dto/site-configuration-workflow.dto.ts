import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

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
