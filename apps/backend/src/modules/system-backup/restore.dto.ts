import { IsBoolean, IsString, Length } from 'class-validator';

export class SystemBackupRestoreConfirmDto {
  @IsString()
  @Length(8, 240)
  reason!: string;

  @IsString()
  @Length(10, 180)
  confirmationText!: string;
}

export class SystemBackupRestoreSignoffDto {
  @IsBoolean() ownerIdentity!: boolean;
  @IsBoolean() rbacAndMfa!: boolean;
  @IsBoolean() sessionsAndAccessGrants!: boolean;
  @IsBoolean() auditAndOutbox!: boolean;
  @IsBoolean() mediaIntegrity!: boolean;
  @IsBoolean() legalHoldAndRetention!: boolean;
  @IsBoolean() externalProviderReconciliation!: boolean;
  @IsBoolean() configurationAndSecrets!: boolean;
}

export class SystemBackupRestoreRollbackDto {
  @IsString()
  @Length(8, 240)
  reason!: string;

  @IsString()
  @Length(10, 180)
  confirmationText!: string;
}
