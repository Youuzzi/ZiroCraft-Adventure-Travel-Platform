import { IsDateString, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateDepartureDto {
  @IsDateString()
  expectedUpdatedAt!: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsDateString()
  bookingOpensAt?: string;

  @IsOptional()
  @IsDateString()
  bookingClosesAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  capacityTotal?: number;

  @IsOptional()
  @IsIn(['PUBLISHED'])
  status?: 'PUBLISHED';
}
