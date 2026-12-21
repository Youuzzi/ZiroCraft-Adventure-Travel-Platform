import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateDepartureDto {
  @IsUUID()
  travelProductId!: string;

  @IsOptional()
  @IsUUID()
  pricePackageId?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;

  @IsDateString()
  bookingOpensAt!: string;

  @IsDateString()
  bookingClosesAt!: string;

  @IsIn(['PARTICIPANT', 'GROUP'])
  capacityUnit!: 'PARTICIPANT' | 'GROUP';

  @IsInt()
  @Min(1)
  @Max(2147483647)
  capacityTotal!: number;
}
