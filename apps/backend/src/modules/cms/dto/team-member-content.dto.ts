import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class TeamMemberCredentialDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  issuer?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1900)
  year?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  displayNote?: string | null;
}

export class TeamMemberContentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  displayName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  roleLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  biography?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  experienceLabel?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1900)
  experienceStartYear?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  tripCount?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(5)
  ratingValue?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  reviewCount?: number | null;

  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  specialties: string[] = [];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TeamMemberCredentialDto)
  credentials: TeamMemberCredentialDto[] = [];
}
