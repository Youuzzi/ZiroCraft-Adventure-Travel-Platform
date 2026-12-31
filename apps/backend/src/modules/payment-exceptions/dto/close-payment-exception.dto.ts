import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class ClosePaymentExceptionDto {
  @IsIn(['CLOSE_DUPLICATE', 'CLOSE_INVALID'])
  resolutionCode!: 'CLOSE_DUPLICATE' | 'CLOSE_INVALID';

  @IsString()
  @MinLength(8)
  @MaxLength(240)
  reason!: string;
}
