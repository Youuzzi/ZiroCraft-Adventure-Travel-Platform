import { IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateCrewRosterEntryDto {
  @IsOptional()
  @IsUUID()
  crewProfileId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  roleLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsInt()
  @Min(1)
  expectedVersion!: number;
}
