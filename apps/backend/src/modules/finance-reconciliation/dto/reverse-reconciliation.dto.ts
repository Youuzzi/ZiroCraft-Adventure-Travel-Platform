import { IsString, MaxLength, MinLength } from 'class-validator';

export class ReverseReconciliationDto {
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(500)
  evidenceReference!: string;
}
