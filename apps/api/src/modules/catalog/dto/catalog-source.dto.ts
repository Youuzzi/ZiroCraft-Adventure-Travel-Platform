import { IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class CreateDestinationDto {
  @IsString() @Matches(slugPattern) @MaxLength(180) slug!: string;
  @IsString() @MinLength(1) @MaxLength(180) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(160) region?: string | null;
}

export class UpdateDestinationDto {
  @IsISO8601({ strict: true }) expectedUpdatedAt!: string;
  @IsOptional() @IsString() @Matches(slugPattern) @MaxLength(180) slug?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) name?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(160) region?: string | null;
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
