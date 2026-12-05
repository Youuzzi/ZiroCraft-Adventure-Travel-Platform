import { Module } from '@nestjs/common';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { SessionAuthGuard } from './auth/session-auth.guard.js';
import { PermissionsGuard } from './authorization/permissions.guard.js';
import { PasswordHasher } from './security/password-hasher.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuditService,
    AuthService,
    PasswordHasher,
    SessionAuthGuard,
    PermissionsGuard,
  ],
  exports: [AuthService, SessionAuthGuard, PermissionsGuard],
})
export class IdentityAccessModule {}
