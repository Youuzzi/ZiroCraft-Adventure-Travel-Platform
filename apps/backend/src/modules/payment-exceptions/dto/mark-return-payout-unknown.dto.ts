import { IsString, MaxLength, MinLength } from 'class-validator';

export class MarkReturnPayoutUnknownDto {
  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
