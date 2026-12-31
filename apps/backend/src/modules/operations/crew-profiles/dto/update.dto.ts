import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateCrewProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  publicBio?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phonePrivate?: string | null;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedVersion!: number;
}
