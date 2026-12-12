import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCrewProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  publicBio?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phonePrivate?: string | null;
}
