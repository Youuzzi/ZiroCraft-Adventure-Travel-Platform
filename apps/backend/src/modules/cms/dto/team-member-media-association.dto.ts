import { IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class TeamMemberMediaAssociationDto {
  @IsUUID()
  mediaAssetId!: string;

  @IsIn(['PORTRAIT', 'GALLERY_IMAGE'])
  usageRole!: 'PORTRAIT' | 'GALLERY_IMAGE';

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
