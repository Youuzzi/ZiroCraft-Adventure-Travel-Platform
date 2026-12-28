import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ItineraryItemInputDto {
  @IsInt()
  @Min(0)
  sortOrder!: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  timeLabel?: string | null;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string | null;
}

export class ItineraryDayInputDto {
  @IsInt()
  @Min(1)
  dayNumber!: number;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItineraryItemInputDto)
  items!: ItineraryItemInputDto[];
}

export class CreateItineraryVariantDto {
  @IsUUID()
  packageId!: string;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  summary?: string | null;

  @IsInt()
  @Min(1)
  durationDays!: number;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItineraryDayInputDto)
  days!: ItineraryDayInputDto[];
}

export class UpdateItineraryVariantDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  summary?: string | null;

  @IsInt()
  @Min(1)
  durationDays!: number;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ItineraryDayInputDto)
  days!: ItineraryDayInputDto[];
}

export class DeactivateItineraryVariantDto {
  @IsString()
  @MaxLength(500)
  reason!: string;
}
