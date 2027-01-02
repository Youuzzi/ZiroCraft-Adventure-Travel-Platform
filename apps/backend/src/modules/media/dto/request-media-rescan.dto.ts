import { IsString, MaxLength, MinLength } from 'class-validator';

export class RequestMediaRescanDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}
