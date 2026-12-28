import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class NavigationItemInputDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(1) @MaxLength(160) label!: string;
  @IsString() @Matches(/^(PAGE|URL|SYSTEM_ROUTE)$/) targetType!: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
  @IsString() @MinLength(1) @MaxLength(500) targetValue!: string;
  @IsInt() @Min(0) sortOrder!: number;
  @IsBoolean() isActive!: boolean;
}

export class ReplaceNavigationItemsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NavigationItemInputDto)
  items!: NavigationItemInputDto[];
}

export class CreateFaqDto {
  @IsString() @MinLength(1) @MaxLength(500) question!: string;
  @IsString() @MinLength(1) answer!: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string | null;
  @IsInt() @Min(0) sortOrder!: number;
  @IsBoolean() isPublished!: boolean;
}

export class UpdateFaqDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(500) question?: string;
  @IsOptional() @IsString() @MinLength(1) answer?: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string | null;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() isPublished?: boolean;
}

export class ReorderFaqDto {
  @IsArray() @IsUUID(undefined, { each: true }) faqIds!: string[];
}

export class CreateGalleryDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(180) slug!: string;
  @IsString() @MinLength(1) @MaxLength(240) title!: string;
  @IsOptional() @IsString() description?: string | null;
}

export class GalleryItemInputDto {
  @IsUUID() mediaAssetId!: string;
  @IsInt() @Min(0) sortOrder!: number;
  @IsOptional() @IsString() caption?: string | null;
}

export class ReplaceGalleryItemsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GalleryItemInputDto)
  items!: GalleryItemInputDto[];
}
