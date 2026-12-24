import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreatePaymentAttemptDto {
  @IsString()
  @IsIn(['FULL', 'DEPOSIT', 'BALANCE'])
  paymentStage!: 'FULL' | 'DEPOSIT' | 'BALANCE';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  participantReference?: string;
}
