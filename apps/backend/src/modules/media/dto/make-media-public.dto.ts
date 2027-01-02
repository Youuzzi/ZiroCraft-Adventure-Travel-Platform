import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';

export class MakeMediaPublicDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;

  @IsDateString()
  expectedUpdatedAt!: string;
}
