import { IsBoolean, IsISO8601, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateExpenseCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;
}

export class UpdateExpenseCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsBoolean()
  isActive!: boolean;

  @IsString()
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}
