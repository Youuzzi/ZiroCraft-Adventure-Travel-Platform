import { IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class CreateDestinationDto {
  @IsString() @Matches(slugPattern) @MaxLength(180) slug!: string;
  @IsString() @MinLength(1) @MaxLength(180) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(160) region?: string | null;
  @IsOptional() @IsIn(['UNVERIFIED', 'REQUIRED', 'NOT_REQUIRED']) registeredAddressPolicy?: 'UNVERIFIED' | 'REQUIRED' | 'NOT_REQUIRED';
}

export class UpdateDestinationDto {
  @IsISO8601({ strict: true }) expectedUpdatedAt!: string;
  @IsOptional() @IsString() @Matches(slugPattern) @MaxLength(180) slug?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) name?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(160) region?: string | null;
  @IsOptional() @IsIn(['UNVERIFIED', 'REQUIRED', 'NOT_REQUIRED']) registeredAddressPolicy?: 'UNVERIFIED' | 'REQUIRED' | 'NOT_REQUIRED';
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE', 'ARCHIVED']) status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}

export class CreateExperienceCategoryDto {
  @IsString() @Matches(slugPattern) @MaxLength(120) slug!: string;
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
}

export class UpdateExperienceCategoryDto {
  @IsISO8601({ strict: true }) expectedUpdatedAt!: string;
  @IsOptional() @IsString() @Matches(slugPattern) @MaxLength(120) slug?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE', 'ARCHIVED']) status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}

 
export class SetDestinationCoverDto {
  @IsISO8601({ strict: true }) expectedUpdatedAt!: string;
  @IsString() @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) mediaAssetId!: string;
  @IsOptional() @IsString() @MaxLength(500) altText?: string | null;
  @IsOptional() @IsString() @MaxLength(500) caption?: string | null;
}
