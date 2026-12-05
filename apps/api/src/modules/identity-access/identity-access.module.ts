import { Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service.js';
import { MfaController } from './auth/mfa.controller.js';
import { MfaService } from './auth/mfa.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { SessionAuthGuard } from './auth/session-auth.guard.js';
import { PermissionsGuard } from './authorization/permissions.guard.js';
import { PasswordHasher } from './security/password-hasher.js';
import { MfaEncryptionService } from './security/mfa-encryption.service.js';
import { TotpService } from './security/totp.service.js';
import { StepUpGuard } from './authorization/step-up.guard.js';

@Module({
  controllers: [AuthController, MfaController],
  providers: [
    AuditService,
    AuthService,
    PasswordHasher,
    MfaEncryptionService,
    TotpService,
    MfaService,
    SessionAuthGuard,
    PermissionsGuard,
    StepUpGuard,
  ],
  exports: [AuthService, MfaService, SessionAuthGuard, PermissionsGuard, StepUpGuard],
})
export class IdentityAccessModule {}
