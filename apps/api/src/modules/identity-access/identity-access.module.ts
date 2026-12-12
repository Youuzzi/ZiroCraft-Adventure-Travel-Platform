import { Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth/auth.controller.js';\nimport { IdentityLifecycleController } from './auth/identity-lifecycle.controller.js';\nimport { IdentityLifecycleService } from './auth/identity-lifecycle.service.js';
import { MfaController } from './auth/mfa.controller.js';
import { MfaService } from './auth/mfa.service.js';
import { AuthService } from './auth/auth.service.js';
import { SessionAuthGuard } from './auth/session-auth.guard.js';
import { PermissionsGuard } from './authorization/permissions.guard.js';
import { StepUpGuard } from './authorization/step-up.guard.js';
import { PasswordHasher } from './security/password-hasher.js';
import { MfaEncryptionService } from './security/mfa-encryption.service.js';
import { RateLimitService } from './security/rate-limit.service.js';
import { TotpService } from './security/totp.service.js';\nimport { IdentityEmailDeliveryWorker } from './security/identity-email-delivery.worker.js';

@Module({
  controllers: [AuthController, MfaController, IdentityLifecycleController],
  providers: [
    AuditService,
    AuthService,\n    IdentityLifecycleService,
    MfaService,
    PasswordHasher,
    MfaEncryptionService,
    RateLimitService,
    TotpService,\n    IdentityEmailDeliveryWorker,
    SessionAuthGuard,
    PermissionsGuard,
    StepUpGuard,
  ],
  exports: [AuthService, SessionAuthGuard, PermissionsGuard],
})
export class IdentityAccessModule {}
