import { IsIn, IsString } from 'class-validator';

export class CreatePaymentAttemptDto {
  @IsString()
  @IsIn(['FULL', 'DEPOSIT', 'BALANCE'])
  paymentStage!: 'FULL' | 'DEPOSIT' | 'BALANCE';
}
