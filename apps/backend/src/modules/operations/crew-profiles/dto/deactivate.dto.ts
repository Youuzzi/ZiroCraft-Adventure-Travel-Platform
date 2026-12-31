import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeactivateCrewProfileDto {
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
