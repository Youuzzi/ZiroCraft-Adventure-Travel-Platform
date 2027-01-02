import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class SiteConfigurationMediaAssociationDto {
  @IsUUID()
  mediaAssetId!: string;

  @IsIn(['BRAND_LOGO'])
  usageRole!: 'BRAND_LOGO';

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  altText!: string;
}
