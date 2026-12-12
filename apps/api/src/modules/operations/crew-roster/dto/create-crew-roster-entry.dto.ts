import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateCrewRosterEntryDto {
  @IsUUID()
  crewProfileId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  roleLabel!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
