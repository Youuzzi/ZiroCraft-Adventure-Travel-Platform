import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class DepartureMeetingPointItemDto {
  @IsUUID()
  pricePackageId!: string;

  @IsUUID()
  meetingPointId!: string;

  @IsOptional()
  @IsUUID()
  itineraryVariantId?: string | null;
}

export class ReplaceDepartureMeetingPointsDto {
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DepartureMeetingPointItemDto)
  items!: DepartureMeetingPointItemDto[];
}
