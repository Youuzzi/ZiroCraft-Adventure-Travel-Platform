import { IsIn, IsString, Length } from 'class-validator';

export class DecideRefundDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsString()
  @Length(8, 240)
  decisionReason!: string;
}
