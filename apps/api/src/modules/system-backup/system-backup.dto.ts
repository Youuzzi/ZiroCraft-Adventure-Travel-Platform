import { IsString, Length } from 'class-validator';

export class SystemBackupReasonDto {
  @IsString()
  @Length(8, 240)
  reason!: string;
}
