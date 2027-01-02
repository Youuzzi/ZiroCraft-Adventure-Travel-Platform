import { IsUUID, Matches } from 'class-validator';

export class MfaCodeDto {
  @Matches(/^\d{6}$/)
  code!: string;
}

export class MfaEnrollmentVerifyDto extends MfaCodeDto {
  @IsUUID()
  credentialId!: string;
}

export class MfaRecoveryCodeDto {
  @Matches(/^[A-Za-z0-9_-]{20,40}$/)
  code!: string;
}
