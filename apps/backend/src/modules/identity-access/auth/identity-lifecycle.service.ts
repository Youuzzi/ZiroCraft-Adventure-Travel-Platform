import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../audit/audit.service.js';
import { PasswordHasher } from '../security/password-hasher.js';
import { sealIdentityDeliveryPayload } from '../security/identity-delivery-envelope.js';
import type { AuthenticatedUser } from './types.js';

type IdentityTransaction = Pick<PrismaService, '$queryRaw' | '$executeRaw'>;

interface IdentityUserRow {
  id: string;
  email: string;
  normalized_email: string;
  display_name: string;
  status: string;
}
interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
}
interface IdentityTokenRow {
  id: string;
  user_id: string;
  email_normalized: string;
  expires_at: Date;
  consumed_at: Date | null;
  revoked_at: Date | null;
  status: string;
  email_verified?: boolean;
  email_matches?: boolean;
}

function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
function tokenDigest(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

const ADMIN_FINANCE_READ_EXPORT_PERMISSIONS = new Set([
  'finance.read',
  'finance.report.read',
  'finance.report.export',
  'finance.report.download',
]);

export function isAdminDelegatablePermissionCode(permissionCode: string): boolean {
  const code = permissionCode.trim();
  if (!/^[a-z][a-z0-9_.]{2,99}$/.test(code)) return false;
  if (code === 'identity.user.manage' || code === 'identity.session.revoke') return true;
  if (code.startsWith('identity.') || code.startsWith('system.backup.')) return false;
  if (code === 'notification.integration.manage') return false;
  if (code.startsWith('finance.')) return ADMIN_FINANCE_READ_EXPORT_PERMISSIONS.has(code);
  return true;
}
function invitationTtlHours(): number {
  const value = Number(process.env.IDENTITY_INVITATION_TTL_HOURS ?? 72);
  if (!Number.isSafeInteger(value) || value < 1 || value > 168) {
    throw new Error('IDENTITY_INVITATION_TTL_HOURS must be between 1 and 168');
  }
  return value;
}
function passwordResetTtlMinutes(): number {
  const value = Number(process.env.IDENTITY_PASSWORD_RESET_TTL_MINUTES ?? 15);
  if (!Number.isSafeInteger(value) || value < 5 || value > 60) {
    throw new Error('IDENTITY_PASSWORD_RESET_TTL_MINUTES must be between 5 and 60');
  }
  return value;
}
function passwordPolicy(password: string): void {
  if (password.length < 12 || password.length > 128) {
    throw new BadRequestException({ code: 'PASSWORD_POLICY_VIOLATION' });
  }
}

@Injectable()
export class IdentityLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async getRoleCatalog() {
    const roles = await this.prisma.$queryRaw<
      Array<{
        code: string;
        name: string;
        description: string | null;
        is_system: boolean;
        permission_codes: string[];
      }>
    >`
      SELECT role.code, role.name, role.description, role.is_system,
        COALESCE(array_agg(permission.code ORDER BY permission.code)
          FILTER (WHERE permission.code IS NOT NULL), ARRAY[]::varchar[]) AS permission_codes
      FROM roles role
      LEFT JOIN role_permissions grant_row ON grant_row.role_id = role.id
      LEFT JOIN permissions permission ON permission.id = grant_row.permission_id
      GROUP BY role.id, role.code, role.name, role.description, role.is_system
      ORDER BY role.code
    `;
    return roles.map((role) => ({
      code: role.code,
      name: role.name,
      description: role.description,
      isSystem: role.is_system,
      delegable: role.code === 'ADMIN',
      permissions: role.permission_codes,
    }));
  }

  async getUserRoleAssignments(userId: string) {
    const users = await this.prisma.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM users WHERE id = ${userId}::uuid
    `;
    const user = users[0];
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
    const roles = await this.prisma.$queryRaw<
      Array<{ code: string; name: string; assigned_at: Date }>
    >`
      SELECT role.code, role.name, assignment.created_at AS assigned_at
      FROM user_roles assignment
      INNER JOIN roles role ON role.id = assignment.role_id
      WHERE assignment.user_id = ${userId}::uuid
      ORDER BY role.code
    `;
    return {
      userId: user.id,
      status: user.status,
      roles: roles.map((role) => ({
        code: role.code,
        name: role.name,
        assignedAt: role.assigned_at,
      })),
    };
  }

  async grantRole(
    userId: string,
    roleCode: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const code = this.requireDelegableRoleCode(roleCode);
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 8 || normalizedReason.length > 240)
      throw new BadRequestException({ code: 'IDENTITY_ROLE_REASON_INVALID' });
    if (userId === actorId)
      throw new ForbiddenException({ code: 'IDENTITY_ROLE_SELF_TARGET_DENIED' });
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.role.grant:${actorId}`;
    const requestHash = digest({ userId, roleCode: code, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const authority = await this.assertRoleDelegationAuthority(tx, actorId, userId, code);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, roleCode: code, granted: true };
      const inserted = await tx.$queryRaw<Array<{ user_id: string }>>`
        INSERT INTO user_roles (user_id, role_id, assigned_by_user_id, created_at)
        VALUES (${userId}::uuid, ${authority.roleId}::uuid, ${actorId}::uuid, NOW())
        ON CONFLICT (user_id, role_id) DO NOTHING
        RETURNING user_id
      `;
      if (inserted[0]) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actorId,
          action: 'IDENTITY_ROLE_GRANTED',
          entityType: 'USER',
          entityId: userId,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: normalizedReason,
          metadata: { roleCode: code },
        });
      }
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, roleCode: code, granted: true };
    });
  }

  async revokeRole(
    userId: string,
    roleCode: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const code = this.requireDelegableRoleCode(roleCode);
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 8 || normalizedReason.length > 240)
      throw new BadRequestException({ code: 'IDENTITY_ROLE_REASON_INVALID' });
    if (userId === actorId)
      throw new ForbiddenException({ code: 'IDENTITY_ROLE_SELF_TARGET_DENIED' });
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.role.revoke:${actorId}`;
    const requestHash = digest({ userId, roleCode: code, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const authority = await this.assertRoleDelegationAuthority(tx, actorId, userId, code);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, roleCode: code, revoked: true };
      const deleted = await tx.$queryRaw<Array<{ user_id: string }>>`
        DELETE FROM user_roles
        WHERE user_id = ${userId}::uuid AND role_id = ${authority.roleId}::uuid
        RETURNING user_id
      `;
      if (!deleted[0]) throw new ConflictException({ code: 'IDENTITY_ROLE_GRANT_NOT_FOUND' });
      const revokedPermissionGrants = await tx.$queryRaw<
        Array<{ id: string; permission_code: string }>
      >`
        UPDATE user_permission_grants grant_row
        SET revoked_at = NOW(), revoked_by_user_id = ${actorId}::uuid
        FROM permissions permission
        WHERE grant_row.user_id = ${userId}::uuid
          AND grant_row.permission_id = permission.id
          AND grant_row.revoked_at IS NULL
        RETURNING grant_row.id::text AS id, permission.code AS permission_code
      `;
      for (const grant of revokedPermissionGrants) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actorId,
          action: 'IDENTITY_PERMISSION_REVOKED',
          entityType: 'USER_PERMISSION_GRANT',
          entityId: grant.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: normalizedReason,
          metadata: { targetUserId: userId, permissionCode: grant.permission_code, roleCode: code },
        });
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_ROLE_REVOKED',
        entityType: 'USER',
        entityId: userId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: normalizedReason,
        metadata: { roleCode: code },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, roleCode: code, revoked: true };
    });
  }

  async listAdminUsers() {
    return this.prisma
      .$queryRawUnsafe<
        Array<{
          id: string;
          email: string;
          display_name: string;
          status: string;
          created_at: Date;
          active_permission_count: number;
        }>
      >(
        'SELECT u.id, u.email, u.display_name, u.status, u.created_at, ' +
          'COUNT(g.id) FILTER (WHERE g.revoked_at IS NULL)::int AS active_permission_count ' +
          'FROM users u INNER JOIN user_roles ur ON ur.user_id = u.id ' +
          "INNER JOIN roles r ON r.id = ur.role_id AND r.code = 'ADMIN' AND r.is_system = true " +
          'LEFT JOIN user_permission_grants g ON g.user_id = u.id ' +
          "WHERE NOT EXISTS (SELECT 1 FROM user_roles owner_assignment JOIN roles owner_role ON owner_role.id = owner_assignment.role_id WHERE owner_assignment.user_id = u.id AND owner_role.code = 'OWNER' AND owner_role.is_system = true) " +
          'GROUP BY u.id, u.email, u.display_name, u.status, u.created_at ' +
          'ORDER BY u.created_at DESC, u.id',
      )
      .then((rows) =>
        rows.map((row) => ({
          userId: row.id,
          email: row.email,
          displayName: row.display_name,
          status: row.status,
          createdAt: row.created_at,
          activePermissionCount: row.active_permission_count,
        })),
      );
  }

  async getPermissionCatalog() {
    const permissions = await this.prisma.$queryRawUnsafe<
      Array<{ code: string; description: string | null }>
    >(
      "SELECT code, description FROM permissions WHERE (code NOT LIKE 'identity.%' OR code IN ('identity.user.manage', 'identity.session.revoke')) AND code NOT LIKE 'system.backup.%' ORDER BY code",
    );
    return permissions.map((permission) => ({
      ...permission,
      grantable: isAdminDelegatablePermissionCode(permission.code),
    }));
  }

  async getUserPermissionAssignments(userId: string) {
    const users = await this.prisma.$queryRawUnsafe<Array<{ id: string; status: string }>>(
      "SELECT u.id, u.status FROM users u WHERE u.id = $1::uuid AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'ADMIN' AND r.is_system = true) AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true)",
      userId,
    );
    if (!users[0]) throw new NotFoundException({ code: 'ADMIN_USER_NOT_FOUND' });
    const permissions = await this.prisma.$queryRawUnsafe<
      Array<{
        code: string;
        description: string | null;
        grant_id: string | null;
        granted_at: Date | null;
        granted_by_user_id: string | null;
      }>
    >(
      "SELECT p.code, p.description, g.id AS grant_id, g.created_at AS granted_at, g.granted_by_user_id FROM permissions p LEFT JOIN user_permission_grants g ON g.permission_id = p.id AND g.user_id = $1::uuid AND g.revoked_at IS NULL WHERE (p.code NOT LIKE 'identity.%' OR p.code IN ('identity.user.manage', 'identity.session.revoke')) AND p.code NOT LIKE 'system.backup.%' ORDER BY p.code",
      userId,
    );
    return {
      userId,
      status: users[0].status,
      permissions: permissions.map((row) => ({
        code: row.code,
        description: row.description,
        grantable: isAdminDelegatablePermissionCode(row.code),
        granted: row.grant_id !== null,
        ...(row.grant_id
          ? {
              grantId: row.grant_id,
              grantedAt: row.granted_at,
              grantedByUserId: row.granted_by_user_id,
            }
          : {}),
      })),
    };
  }

  async grantUserPermission(
    userId: string,
    permissionCode: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const code = permissionCode.trim();
    const normalizedReason = reason.trim();
    if (!isAdminDelegatablePermissionCode(code))
      throw new BadRequestException({ code: 'IDENTITY_PERMISSION_NOT_GRANTABLE' });
    if (normalizedReason.length < 8 || normalizedReason.length > 240)
      throw new BadRequestException({ code: 'IDENTITY_PERMISSION_REASON_INVALID' });
    if (userId === actorId)
      throw new ForbiddenException({ code: 'IDENTITY_PERMISSION_SELF_TARGET_DENIED' });
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = 'identity.permission.grant:' + actorId;
    const requestHash = digest({ userId, permissionCode: code, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, permissionCode: code, granted: true };
      const actors = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT u.id FROM users u WHERE u.id = $1::uuid AND u.status = 'ACTIVE' AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true) FOR SHARE",
        actorId,
      );
      if (!actors[0]) {
        throw new ForbiddenException({ code: 'IDENTITY_PERMISSION_OWNER_REQUIRED' });
      }
      const targets = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT u.id FROM users u WHERE u.id = $1::uuid AND u.status IN ('ACTIVE','INVITED') AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'ADMIN' AND r.is_system = true) AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true) FOR UPDATE",
        userId,
      );
      if (!targets[0]) throw new NotFoundException({ code: 'ADMIN_USER_NOT_FOUND' });
      const permission = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM permissions WHERE code = $1',
        code,
      );
      if (!permission[0]) throw new NotFoundException({ code: 'IDENTITY_PERMISSION_NOT_FOUND' });
      const existing = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM user_permission_grants WHERE user_id = $1::uuid AND permission_id = $2::uuid AND revoked_at IS NULL FOR UPDATE',
        userId,
        permission[0].id,
      );
      if (existing[0]) {
        await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
        return { userId, permissionCode: code, granted: true, alreadyGranted: true };
      }
      const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'INSERT INTO user_permission_grants (user_id, permission_id, granted_by_user_id, reason, created_at) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, NOW()) RETURNING id',
        userId,
        permission[0].id,
        actorId,
        normalizedReason,
      );
      if (!inserted[0]) throw new ConflictException({ code: 'IDENTITY_PERMISSION_GRANT_FAILED' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_PERMISSION_GRANTED',
        entityType: 'USER_PERMISSION_GRANT',
        entityId: inserted[0].id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: normalizedReason,
        metadata: { targetUserId: userId, permissionCode: code },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, permissionCode: code, grantId: inserted[0].id, granted: true };
    });
  }

  async revokeUserPermission(
    userId: string,
    permissionCode: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const code = permissionCode.trim();
    const normalizedReason = reason.trim();
    if (!isAdminDelegatablePermissionCode(code))
      throw new BadRequestException({ code: 'IDENTITY_PERMISSION_NOT_GRANTABLE' });
    if (normalizedReason.length < 8 || normalizedReason.length > 240)
      throw new BadRequestException({ code: 'IDENTITY_PERMISSION_REASON_INVALID' });
    if (userId === actorId)
      throw new ForbiddenException({ code: 'IDENTITY_PERMISSION_SELF_TARGET_DENIED' });
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = 'identity.permission.revoke:' + actorId;
    const requestHash = digest({ userId, permissionCode: code, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, permissionCode: code, revoked: true };
      const actors = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT u.id FROM users u WHERE u.id = $1::uuid AND u.status = 'ACTIVE' AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true) FOR SHARE",
        actorId,
      );
      if (!actors[0]) throw new ForbiddenException({ code: 'IDENTITY_PERMISSION_OWNER_REQUIRED' });
      const targets = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT u.id FROM users u WHERE u.id = $1::uuid AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'ADMIN' AND r.is_system = true) AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true) FOR UPDATE",
        userId,
      );
      if (!targets[0]) throw new NotFoundException({ code: 'ADMIN_USER_NOT_FOUND' });
      const grants = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT g.id FROM user_permission_grants g JOIN permissions p ON p.id = g.permission_id WHERE g.user_id = $1::uuid AND p.code = $2 AND g.revoked_at IS NULL FOR UPDATE',
        userId,
        code,
      );
      const grant = grants[0];
      if (!grant) throw new ConflictException({ code: 'IDENTITY_PERMISSION_GRANT_NOT_FOUND' });
      await tx.$executeRawUnsafe(
        'UPDATE user_permission_grants SET revoked_at = NOW(), revoked_by_user_id = $2::uuid WHERE id = $1::uuid AND revoked_at IS NULL',
        grant.id,
        actorId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_PERMISSION_REVOKED',
        entityType: 'USER_PERMISSION_GRANT',
        entityId: grant.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: normalizedReason,
        metadata: { targetUserId: userId, permissionCode: code },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, permissionCode: code, grantId: grant.id, revoked: true };
    });
  }

  private requireDelegableRoleCode(roleCode: string): string {
    const code = roleCode.trim().toUpperCase();
    if (code !== 'ADMIN') throw new BadRequestException({ code: 'IDENTITY_ROLE_NOT_DELEGABLE' });
    return code;
  }

  private async assertRoleDelegationAuthority(
    tx: IdentityTransaction,
    actorId: string,
    targetUserId: string,
    roleCode: string,
  ): Promise<{ roleId: string }> {
    const actors = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${actorId}::uuid AND status = 'ACTIVE' FOR SHARE
    `;
    if (!actors[0]) throw new ForbiddenException({ code: 'IDENTITY_ROLE_ACTOR_NOT_ACTIVE' });
    const targets = await tx.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM users WHERE id = ${targetUserId}::uuid FOR UPDATE
    `;
    if (!targets[0]) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
    if (targets[0].status !== 'INVITED' && targets[0].status !== 'ACTIVE') {
      throw new ConflictException({ code: 'IDENTITY_ROLE_TARGET_NOT_ASSIGNABLE' });
    }
    const roles = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM roles WHERE code = ${roleCode} AND is_system = true FOR SHARE
    `;
    const role = roles[0];
    if (!role) throw new ConflictException({ code: 'IDENTITY_ROLE_NOT_PROVISIONED' });
    const actorPermissions = await tx.$queryRaw<Array<{ code: string }>>`
      SELECT DISTINCT permission.code
      FROM user_roles assignment
      INNER JOIN role_permissions grant_row ON grant_row.role_id = assignment.role_id
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE assignment.user_id = ${actorId}::uuid
    `;
    const actorCodes = new Set(actorPermissions.map((row) => row.code));
    if (!actorCodes.has('identity.role.manage')) {
      throw new ForbiddenException({ code: 'IDENTITY_ROLE_MANAGE_REQUIRED' });
    }
    const targetPermissions = await tx.$queryRaw<Array<{ code: string }>>`
      SELECT permission.code
      FROM role_permissions grant_row
      INNER JOIN permissions permission ON permission.id = grant_row.permission_id
      WHERE grant_row.role_id = ${role.id}::uuid
    `;
    if (targetPermissions.some((permission) => !actorCodes.has(permission.code))) {
      throw new ForbiddenException({ code: 'IDENTITY_ROLE_DELEGATION_CEILING_EXCEEDED' });
    }
    return { roleId: role.id };
  }

  async bootstrapFirstOwner(input: {
    email: string;
    displayName: string;
    reason: string;
    operationReference: string;
    installationReference: string;
    actorReference: string;
  }) {
    const email = input.email.trim();
    const normalizedEmail = email.toLowerCase();
    const displayName = input.displayName.trim();
    const reason = input.reason.trim();
    const operationReference = input.operationReference.trim();
    const installationReference = input.installationReference.trim();
    const actorReference = input.actorReference.trim();
    const emailParts = email.split('@');
    const emailDomain = emailParts[1] ?? '';
    if (
      emailParts.length !== 2 ||
      !emailParts[0] ||
      !emailDomain.includes('.') ||
      emailDomain.startsWith('.') ||
      emailDomain.endsWith('.') ||
      email.length > 320 ||
      !displayName ||
      displayName.length > 160 ||
      !reason ||
      reason.length > 240 ||
      !/^[A-Za-z0-9._:-]{8,160}$/.test(operationReference) ||
      !/^[A-Za-z0-9._:-]{2,120}$/.test(installationReference) ||
      !/^[A-Za-z0-9._:-]{2,160}$/.test(actorReference)
    ) {
      throw new BadRequestException({ code: 'FIRST_OWNER_BOOTSTRAP_INPUT_INVALID' });
    }
    this.assertEmailDeliveryConfigured();

    const scope = 'identity.first_owner.bootstrap';
    const requestHash = digest({ normalizedEmail, displayName, reason, installationReference });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, operationReference);
      const replay = await this.findIdempotency(tx, scope, operationReference, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);

      await tx.$queryRaw<Array<{ locked: number }>>`
        SELECT 1::int AS locked
        FROM (SELECT pg_advisory_xact_lock(hashtextextended('zirocraft:first-owner-bootstrap:v1', 0))) AS lock_acquired
      `;
      const previousBootstrap = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM audit_events
        WHERE actor_type = 'BOOTSTRAP'
          AND action = 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED'
        LIMIT 1
      `;
      if (previousBootstrap[0]) {
        throw new ConflictException({ code: 'FIRST_OWNER_ALREADY_BOOTSTRAPPED' });
      }

      const ownerRoles = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM roles WHERE code = 'OWNER' AND is_system = true FOR UPDATE
      `;
      const ownerRole = ownerRoles[0];
      if (!ownerRole) throw new ConflictException({ code: 'OWNER_SYSTEM_ROLE_NOT_PROVISIONED' });

      const existingOwners = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT ur.user_id
        FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id
        WHERE r.code = 'OWNER' AND r.is_system = true
        LIMIT 1
      `;
      if (existingOwners[0]) {
        throw new ConflictException({ code: 'FIRST_OWNER_ALREADY_ASSIGNED' });
      }

      const existingUsers = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE normalized_email = ${normalizedEmail} LIMIT 1
      `;
      if (existingUsers[0])
        throw new ConflictException({ code: 'IDENTITY_EMAIL_ALREADY_REGISTERED' });

      const users = await tx.$queryRaw<IdentityUserRow[]>`
        INSERT INTO users (email, normalized_email, display_name, password_hash, status, created_at, updated_at)
        VALUES (${email}, ${normalizedEmail}, ${displayName}, '!', 'INVITED', NOW(), NOW())
        RETURNING id, email, normalized_email, display_name, status
      `;
      const user = users[0];
      if (!user) throw new ConflictException({ code: 'FIRST_OWNER_CREATE_FAILED' });

      await tx.$executeRaw`
        INSERT INTO user_roles (user_id, role_id, assigned_by_user_id, created_at)
        VALUES (${user.id}::uuid, ${ownerRole.id}::uuid, NULL, NOW())
      `;
      const invitation = await this.issueInvitation(tx, user, null);
      await this.audit.record(tx, {
        actorType: 'BOOTSTRAP',
        actorReference,
        action: 'IDENTITY_FIRST_OWNER_BOOTSTRAPPED',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: randomUUID(),
        reason,
        metadata: {
          roleCode: 'OWNER',
          invitationId: invitation.id,
          expiresAt: invitation.expiresAt.toISOString(),
          operationRef: operationReference,
          installationReference,
        },
      });
      await this.saveIdempotency(tx, scope, operationReference, requestHash, invitation.id);
      return {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        status: user.status,
        invitationExpiresAt: invitation.expiresAt,
      };
    });
  }

  async createInvitation(
    input: {
      email: string;
      displayName?: string;
      permissionCodes?: string[];
      reason: string;
    },
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const email = input.email.trim();
    const normalizedEmail = email.toLowerCase();
    const displayName = input.displayName?.trim() || email;
    const reason = input.reason.trim();
    const permissionCodes = [
      ...new Set((input.permissionCodes ?? []).map((code) => code.trim())),
    ]
      .filter(Boolean)
      .sort();
    if (
      permissionCodes.length > 200 ||
      permissionCodes.some((code) => !isAdminDelegatablePermissionCode(code))
    ) {
      throw new BadRequestException({ code: 'IDENTITY_PERMISSION_NOT_GRANTABLE' });
    }
    this.assertEmailDeliveryConfigured();
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite:${actorId}`;
    const requestHash = digest({ email: normalizedEmail, displayName, permissionCodes, reason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);

      const actors = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT u.id
        FROM users u
        WHERE u.id = ${actorId}::uuid
          AND u.status = 'ACTIVE'
          AND EXISTS (
            SELECT 1
            FROM user_roles ur
            INNER JOIN roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true
          )
        FOR SHARE
      `;
      if (!actors[0]) throw new ForbiddenException({ code: 'IDENTITY_PERMISSION_OWNER_REQUIRED' });

      const existing = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE normalized_email = ${normalizedEmail} FOR UPDATE
      `;
      if (existing[0]) {
        throw new ConflictException({ code: 'IDENTITY_EMAIL_ALREADY_REGISTERED' });
      }

      const users = await tx.$queryRaw<IdentityUserRow[]>`
        INSERT INTO users (email, normalized_email, display_name, password_hash, status, created_at, updated_at)
        VALUES (${email}, ${normalizedEmail}, ${displayName}, '!', 'INVITED', NOW(), NOW())
        ON CONFLICT (normalized_email) DO NOTHING
        RETURNING id, email, normalized_email, display_name, status
      `;
      const user = users[0];
      if (!user) throw new ConflictException({ code: 'IDENTITY_INVITATION_CREATE_FAILED' });

      const adminAuthority = await this.assertRoleDelegationAuthority(
        tx,
        actorId,
        user.id,
        'ADMIN',
      );
      const roleGrant = await tx.$queryRaw<Array<{ user_id: string }>>`
        INSERT INTO user_roles (user_id, role_id, assigned_by_user_id, created_at)
        VALUES (${user.id}::uuid, ${adminAuthority.roleId}::uuid, ${actorId}::uuid, NOW())
        ON CONFLICT (user_id, role_id) DO NOTHING
        RETURNING user_id
      `;
      if (roleGrant[0]) {
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actorId,
          action: 'IDENTITY_ROLE_GRANTED',
          entityType: 'USER',
          entityId: user.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason,
          metadata: { roleCode: 'ADMIN', source: 'STAFF_INVITATION' },
        });
      }

      const permissionRows = permissionCodes.length
        ? await tx.$queryRaw<Array<{ id: string; code: string }>>`
            SELECT id, code FROM permissions
            WHERE code = ANY(${permissionCodes}::text[])
            ORDER BY code
          `
        : [];
      if (permissionRows.length !== permissionCodes.length) {
        throw new BadRequestException({ code: 'IDENTITY_PERMISSION_NOT_FOUND' });
      }
      for (const permission of permissionRows) {
        const grant = await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO user_permission_grants (
            user_id, permission_id, granted_by_user_id, reason, created_at
          )
          VALUES (
            ${user.id}::uuid, ${permission.id}::uuid, ${actorId}::uuid, ${reason}, NOW()
          )
          RETURNING id
        `;
        if (!grant[0]) throw new ConflictException({ code: 'IDENTITY_PERMISSION_GRANT_FAILED' });
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actorId,
          action: 'IDENTITY_PERMISSION_GRANTED',
          entityType: 'USER_PERMISSION_GRANT',
          entityId: grant[0].id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason,
          metadata: {
            targetUserId: user.id,
            permissionCode: permission.code,
            source: 'STAFF_INVITATION',
          },
        });
      }

      const issued = await this.issueInvitation(tx, user, actorId);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_INVITATION_CREATED',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason,
        metadata: {
          invitationId: issued.id,
          expiresAt: issued.expiresAt.toISOString(),
          initialPermissionCodes: permissionCodes,
        },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, issued.id);
      return {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        status: user.status,
        permissionCodes,
        invitationExpiresAt: issued.expiresAt,
      };
    });
  }

  async resendInvitation(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    this.assertEmailDeliveryConfigured();
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite.resend:${actorId}`;
    const requestHash = digest({ userId, reason: reason.trim() });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return this.readInvitation(tx, replay.response_reference);
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      const user = users[0];
      if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
      if (user.status !== 'INVITED') throw new ConflictException({ code: 'USER_NOT_INVITABLE' });

      await tx.$executeRaw`
        UPDATE user_invitations SET revoked_at = NOW()
        WHERE user_id = ${userId}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      await this.cancelQueuedIdentityEmails(tx, userId, 'IDENTITY_INVITATION_EMAIL');
      const issued = await this.issueInvitation(tx, user, actorId);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_INVITATION_RESENT',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: reason.trim(),
        metadata: { invitationId: issued.id, expiresAt: issued.expiresAt.toISOString() },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, issued.id);
      return {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        status: user.status,
        invitationExpiresAt: issued.expiresAt,
      };
    });
  }

  async revokeInvitation(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.user.invite.revoke:${actorId}`;
    const requestHash = digest({ userId, reason: reason.trim() });
    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { id: replay.response_reference, revoked: true };
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
      const user = users[0];
      if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
      if (user.status !== 'INVITED') throw new ConflictException({ code: 'USER_NOT_INVITABLE' });
      await tx.$executeRaw`
        UPDATE user_invitations SET revoked_at = NOW()
        WHERE user_id = ${userId}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      await this.cancelQueuedIdentityEmails(tx, userId, 'IDENTITY_INVITATION_EMAIL');
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'IDENTITY_INVITATION_REVOKED',
        entityType: 'USER',
        entityId: user.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: reason.trim(),
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, user.id);
      return { id: user.id, revoked: true };
    });
  }

  async acceptInvitation(
    token: string,
    password: string,
    context: AuditRequestContext,
  ): Promise<{ accepted: true }> {
    passwordPolicy(password);
    const passwordHash = await this.passwordHasher.hash(password);
    const hash = tokenDigest(token);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const references = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT user_id FROM user_invitations WHERE token_hash = ${hash} LIMIT 1
      `;
        const userId = references[0]?.user_id;
        if (!userId) throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
        const accounts = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
        if (!accounts[0] || accounts[0].status !== 'INVITED') {
          throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
        }
        const tokens = await tx.$queryRaw<IdentityTokenRow[]>`
        SELECT i.id, i.user_id, i.email_normalized, i.expires_at, i.consumed_at, i.revoked_at,
          u.status, (u.email_verified_at IS NOT NULL) AS email_verified,
          (u.normalized_email = i.email_normalized) AS email_matches
        FROM user_invitations i INNER JOIN users u ON u.id = i.user_id
        WHERE i.token_hash = ${hash} AND i.user_id = ${userId}::uuid
        FOR UPDATE OF i
      `;
        const invitation = tokens[0];
        if (
          !invitation ||
          invitation.status !== 'INVITED' ||
          invitation.email_matches !== true ||
          invitation.consumed_at ||
          invitation.revoked_at ||
          invitation.expires_at <= new Date()
        ) {
          throw new UnauthorizedException({ code: 'INVITATION_INVALID_OR_EXPIRED' });
        }
        const updatedUsers = await tx.$executeRaw`
        UPDATE users SET password_hash = ${passwordHash}, status = 'ACTIVE',
          email_verified_at = NOW(), updated_at = NOW()
        WHERE id = ${invitation.user_id}::uuid AND status = 'INVITED'
      `;
        if (updatedUsers !== 1)
          throw new ConflictException({ code: 'INVITATION_ACCEPTANCE_CONFLICT' });
        const consumedTokens = await tx.$executeRaw`
        UPDATE user_invitations SET consumed_at = NOW()
        WHERE id = ${invitation.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
        if (consumedTokens !== 1)
          throw new ConflictException({ code: 'INVITATION_ACCEPTANCE_CONFLICT' });
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorUserId: null,
          actorReference: 'identity.invitation-acceptance',
          action: 'IDENTITY_INVITATION_ACCEPTED',
          entityType: 'USER',
          entityId: invitation.user_id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          metadata: { invitationId: invitation.id },
        });
        return { accepted: true };
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        await this.audit.record(this.prisma, {
          actorType: 'SYSTEM_WORKER',
          actorUserId: null,
          actorReference: 'identity.invitation-acceptance',
          action: 'IDENTITY_INVITATION_ACCEPT_DENIED',
          entityType: 'AUTHENTICATION_ATTEMPT',
          entityId: randomUUID(),
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_OR_EXPIRED_INVITATION_TOKEN',
        });
      }
      throw error;
    }
  }

  async requestPasswordReset(
    emailInput: string,
    context: AuditRequestContext,
  ): Promise<{ accepted: true }> {
    const startedAt = performance.now();
    const normalizedEmail = emailInput.trim().toLowerCase();
    const scopeDigest = createHmac('sha256', this.rateLimitKey())
      .update(normalizedEmail)
      .digest('hex');
    const candidateToken = randomBytes(32).toString('base64url');
    this.assertEmailDeliveryConfigured();
    const candidateHash = tokenDigest(candidateToken);
    const expiresAt = new Date(Date.now() + passwordResetTtlMinutes() * 60 * 1000);
    // Validate delivery encryption before account lookup so missing secrets cannot reveal account existence.
    sealIdentityDeliveryPayload({
      recipient: normalizedEmail,
      template: 'PASSWORD_RESET',
      token: candidateToken,
      expiresAt: expiresAt.toISOString(),
    });

    await this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<IdentityUserRow[]>`
        SELECT id, email, normalized_email, display_name, status
        FROM users WHERE normalized_email = ${normalizedEmail}
          AND status = 'ACTIVE' AND email_verified_at IS NOT NULL
        FOR UPDATE
      `;
      const user = users[0];
      if (user) {
        await tx.$executeRaw`
          UPDATE password_reset_tokens SET revoked_at = NOW()
          WHERE user_id = ${user.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
        `;
        await this.cancelQueuedIdentityEmails(tx, user.id, 'IDENTITY_PASSWORD_RESET_EMAIL');
        await tx.$executeRaw`
          INSERT INTO password_reset_tokens (user_id, email_normalized, token_hash, expires_at)
          VALUES (${user.id}::uuid, ${normalizedEmail}, ${candidateHash}, ${expiresAt})
        `;
        await this.enqueueIdentityEmail(
          tx,
          user.id,
          user.email,
          'PASSWORD_RESET',
          candidateToken,
          expiresAt,
        );
      }
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorUserId: null,
        actorReference: 'identity.password-reset-request',
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'AUTHENTICATION_ATTEMPT',
        entityId: randomUUID(),
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { subjectScopeDigest: scopeDigest },
      });
    });
    const elapsed = performance.now() - startedAt;
    if (elapsed < 250) await new Promise((resolve) => setTimeout(resolve, 250 - elapsed));
    return { accepted: true };
  }

  async suspendUser(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    return this.changeAdminStatus(userId, 'SUSPENDED', reason, key, actorId, context);
  }

  async disableUser(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    return this.changeAdminStatus(userId, 'DISABLED', reason, key, actorId, context);
  }

  async reactivateUser(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    return this.changeAdminStatus(userId, 'ACTIVE', reason, key, actorId, context);
  }

  async revokeAllUserSessions(
    userId: string,
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const normalizedReason = this.requireLifecycleReason(reason);
    if (userId === actorId) {
      throw new ForbiddenException({ code: 'IDENTITY_SESSION_SELF_REVOKE_ALL_DENIED' });
    }
    const idempotencyKey = this.requireIdempotencyKey(key);
    const scope = `identity.session.revoke-all:${actorId}`;
    const requestHash = digest({ userId, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      await this.assertAdminLifecycleActor(tx, actorId, 'identity.session.revoke');
      await this.lockAdminLifecycleTarget(tx, userId);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, revoked: true };

      const revokedSessions = await tx.$executeRaw`
        UPDATE sessions SET revoked_at = NOW()
        WHERE user_id = ${userId}::uuid AND revoked_at IS NULL
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: 'SESSION_REVOKE_ALL',
        entityType: 'USER',
        entityId: userId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: normalizedReason,
        metadata: { sessionsRevoked: revokedSessions },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, revoked: true };
    });
  }

  private async changeAdminStatus(
    userId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED',
    reason: string,
    key: string | undefined,
    actorId: string,
    context: AuditRequestContext,
  ) {
    const normalizedReason = this.requireLifecycleReason(reason);
    if (userId === actorId) {
      throw new ForbiddenException({ code: 'IDENTITY_USER_SELF_LIFECYCLE_DENIED' });
    }
    const idempotencyKey = this.requireIdempotencyKey(key);
    const action =
      nextStatus === 'SUSPENDED' ? 'suspend' : nextStatus === 'DISABLED' ? 'disable' : 'reactivate';
    const scope = `identity.user.${action}:${actorId}`;
    const requestHash = digest({ userId, nextStatus, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      await this.assertAdminLifecycleActor(tx, actorId, 'identity.user.manage');
      const target = await this.lockAdminLifecycleTarget(tx, userId);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) return { userId: replay.response_reference, status: nextStatus };

      const allowed =
        (nextStatus === 'SUSPENDED' && target.status === 'ACTIVE') ||
        (nextStatus === 'DISABLED' &&
          (target.status === 'ACTIVE' || target.status === 'SUSPENDED')) ||
        (nextStatus === 'ACTIVE' && target.status === 'SUSPENDED');
      if (!allowed) {
        throw new ConflictException({ code: 'IDENTITY_USER_LIFECYCLE_TRANSITION_INVALID' });
      }

      await tx.$executeRaw`
        UPDATE users SET status = ${nextStatus}, updated_at = NOW()
        WHERE id = ${userId}::uuid
      `;
      let revokedSessions = 0;
      if (nextStatus !== 'ACTIVE') {
        revokedSessions = await tx.$executeRaw`
          UPDATE sessions SET revoked_at = NOW()
          WHERE user_id = ${userId}::uuid AND revoked_at IS NULL
        `;
      }
      const auditAction =
        nextStatus === 'SUSPENDED'
          ? 'USER_SUSPENDED'
          : nextStatus === 'DISABLED'
            ? 'USER_DISABLED'
            : 'USER_REACTIVATED';
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actorId,
        action: auditAction,
        entityType: 'USER',
        entityId: userId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason: normalizedReason,
        metadata: {
          previousStatus: target.status,
          status: nextStatus,
          sessionsRevoked: revokedSessions,
        },
      });
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, userId);
      return { userId, status: nextStatus };
    });
  }

  private requireLifecycleReason(reason: string): string {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 8 || normalizedReason.length > 240) {
      throw new BadRequestException({ code: 'IDENTITY_USER_LIFECYCLE_REASON_INVALID' });
    }
    return normalizedReason;
  }

  private async assertAdminLifecycleActor(
    tx: IdentityTransaction,
    actorId: string,
    permissionCode: 'identity.user.manage' | 'identity.session.revoke',
  ): Promise<void> {
    const actors = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT actor.id
      FROM users actor
      WHERE actor.id = ${actorId}::uuid AND actor.status = 'ACTIVE'
        AND (
          EXISTS (
            SELECT 1 FROM user_roles assignment
            INNER JOIN roles role ON role.id = assignment.role_id
            WHERE assignment.user_id = actor.id AND role.code = 'OWNER' AND role.is_system = true
          )
          OR EXISTS (
            SELECT 1 FROM user_permission_grants grant_row
            INNER JOIN permissions permission ON permission.id = grant_row.permission_id
            WHERE grant_row.user_id = actor.id AND grant_row.revoked_at IS NULL
              AND permission.code = ${permissionCode}
          )
        )
      FOR SHARE OF actor
    `;
    if (!actors[0]) {
      throw new ForbiddenException({ code: 'IDENTITY_USER_LIFECYCLE_PERMISSION_REQUIRED' });
    }
  }

  private async lockAdminLifecycleTarget(
    tx: IdentityTransaction,
    userId: string,
  ): Promise<{ status: string }> {
    const users = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT status FROM users WHERE id = ${userId}::uuid FOR UPDATE
    `;
    if (!users[0]) throw new NotFoundException({ code: 'ADMIN_USER_NOT_FOUND' });
    const roles = await tx.$queryRaw<Array<{ is_admin: boolean; is_owner: boolean }>>`
      SELECT
        BOOL_OR(role.code = 'ADMIN' AND role.is_system = true) AS is_admin,
        BOOL_OR(role.code = 'OWNER' AND role.is_system = true) AS is_owner
      FROM user_roles assignment
      INNER JOIN roles role ON role.id = assignment.role_id
      WHERE assignment.user_id = ${userId}::uuid
    `;
    if (roles[0]?.is_owner || roles[0]?.is_admin !== true) {
      throw new NotFoundException({ code: 'ADMIN_USER_NOT_FOUND' });
    }
    return users[0];
  }

  async confirmPasswordReset(
    token: string,
    newPassword: string,
    context: AuditRequestContext,
  ): Promise<{ reset: true }> {
    passwordPolicy(newPassword);
    const passwordHash = await this.passwordHasher.hash(newPassword);
    const hash = tokenDigest(token);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const references = await tx.$queryRaw<Array<{ user_id: string }>>`
        SELECT user_id FROM password_reset_tokens WHERE token_hash = ${hash} LIMIT 1
      `;
        const userId = references[0]?.user_id;
        if (!userId) throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
        const accounts = await tx.$queryRaw<
          Array<{ id: string; status: string; email_verified_at: Date | null }>
        >`
        SELECT id, status, email_verified_at FROM users WHERE id = ${userId}::uuid FOR UPDATE
      `;
        if (!accounts[0] || accounts[0].status !== 'ACTIVE' || !accounts[0].email_verified_at) {
          throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
        }
        const tokens = await tx.$queryRaw<IdentityTokenRow[]>`
        SELECT p.id, p.user_id, p.email_normalized, p.expires_at, p.consumed_at, p.revoked_at,
          u.status, (u.email_verified_at IS NOT NULL) AS email_verified,
          (u.normalized_email = p.email_normalized) AS email_matches
        FROM password_reset_tokens p INNER JOIN users u ON u.id = p.user_id
        WHERE p.token_hash = ${hash} AND p.user_id = ${userId}::uuid
        FOR UPDATE OF p
      `;
        const reset = tokens[0];
        if (
          !reset ||
          reset.status !== 'ACTIVE' ||
          reset.email_verified !== true ||
          reset.email_matches !== true ||
          reset.consumed_at ||
          reset.revoked_at ||
          reset.expires_at <= new Date()
        ) {
          throw new UnauthorizedException({ code: 'PASSWORD_RESET_INVALID_OR_EXPIRED' });
        }
        const updatedUsers = await tx.$executeRaw`
        UPDATE users SET password_hash = ${passwordHash}, updated_at = NOW()
        WHERE id = ${reset.user_id}::uuid AND status = 'ACTIVE' AND email_verified_at IS NOT NULL
      `;
        if (updatedUsers !== 1) throw new ConflictException({ code: 'PASSWORD_RESET_CONFLICT' });
        const consumedTokens = await tx.$executeRaw`
        UPDATE password_reset_tokens SET consumed_at = NOW()
        WHERE id = ${reset.id}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
        if (consumedTokens !== 1) throw new ConflictException({ code: 'PASSWORD_RESET_CONFLICT' });
        await tx.$executeRaw`
        UPDATE password_reset_tokens SET revoked_at = NOW()
        WHERE user_id = ${reset.user_id}::uuid AND id <> ${reset.id}::uuid
          AND consumed_at IS NULL AND revoked_at IS NULL
      `;
        await tx.$executeRaw`
        UPDATE sessions SET revoked_at = NOW()
        WHERE user_id = ${reset.user_id}::uuid AND revoked_at IS NULL
      `;
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorUserId: null,
          actorReference: 'identity.password-reset-confirmation',
          action: 'PASSWORD_RESET_COMPLETED',
          entityType: 'USER',
          entityId: reset.user_id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          metadata: { resetTokenId: reset.id, sessionsRevoked: true },
        });
        return { reset: true };
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        await this.audit.record(this.prisma, {
          actorType: 'SYSTEM_WORKER',
          actorUserId: null,
          actorReference: 'identity.password-reset-confirmation',
          action: 'PASSWORD_RESET_DENIED',
          entityType: 'AUTHENTICATION_ATTEMPT',
          entityId: randomUUID(),
          outcome: 'DENIED',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason: 'INVALID_OR_EXPIRED_RESET_TOKEN',
        });
      }
      throw error;
    }
  }

  async changePassword(
    user: AuthenticatedUser,
    currentPassword: string,
    newPassword: string,
    key: string | undefined,
    context: AuditRequestContext,
  ): Promise<{ changed: true }> {
    const idempotencyKey = this.requireIdempotencyKey(key);

    const scope = `identity.password.change:${user.userId}`;
    const requestHash = createHmac('sha256', this.rateLimitKey())
      .update('identity.password.change\0')
      .update(JSON.stringify({ userId: user.userId, currentPassword, newPassword }))
      .digest('hex');

    return this.prisma.$transaction(async (tx) => {
      await this.lockIdempotency(tx, scope, idempotencyKey);
      const replay = await this.findIdempotency(tx, scope, idempotencyKey, requestHash);
      if (replay) {
        if (replay.response_reference !== user.userId) {
          throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISMATCH' });
        }
        return { changed: true };
      }

      const users = await tx.$queryRaw<
        Array<{ id: string; password_hash: string; status: string; mfa_enabled: boolean }>
      >`
        SELECT u.id, u.password_hash, u.status,
          EXISTS (
            SELECT 1 FROM mfa_credentials mc
            WHERE mc.user_id = u.id AND mc.verified_at IS NOT NULL AND mc.revoked_at IS NULL
          ) AS mfa_enabled
        FROM users u
        WHERE u.id = ${user.userId}::uuid
        FOR UPDATE OF u
      `;
      const currentUser = users[0];
      if (!currentUser || currentUser.status !== 'ACTIVE') {
        throw new UnauthorizedException({ code: 'UNAUTHENTICATED' });
      }
      if (currentUser.mfa_enabled) {
        const verifiedAt = user.mfaVerifiedAt ? Date.parse(user.mfaVerifiedAt) : Number.NaN;
        const age = Date.now() - verifiedAt;
        if (user.mfaMethod !== 'TOTP' || !Number.isFinite(verifiedAt) || age < 0 || age > 300_000) {
          throw new ForbiddenException({ code: 'MFA_STEP_UP_REQUIRED' });
        }
      }
      if (!(await this.passwordHasher.verify(currentPassword, currentUser.password_hash))) {
        throw new UnauthorizedException({ code: 'CURRENT_PASSWORD_INVALID' });
      }

      const passwordHash = await this.passwordHasher.hash(newPassword);
      await tx.$executeRaw`
        UPDATE users SET password_hash = ${passwordHash}, updated_at = NOW()
        WHERE id = ${user.userId}::uuid AND status = 'ACTIVE'
      `;
      await tx.$executeRaw`
        UPDATE password_reset_tokens SET revoked_at = NOW()
        WHERE user_id = ${user.userId}::uuid AND consumed_at IS NULL AND revoked_at IS NULL
      `;
      const revokedSessions = await tx.$executeRaw`
        UPDATE sessions SET revoked_at = NOW()
        WHERE user_id = ${user.userId}::uuid AND revoked_at IS NULL
      `;
      await this.saveIdempotency(tx, scope, idempotencyKey, requestHash, user.userId);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'PASSWORD_CHANGED',
        entityType: 'USER',
        entityId: user.userId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        metadata: { sessionsRevoked: revokedSessions },
      });
      return { changed: true };
    });
  }

  private async cancelQueuedIdentityEmails(
    tx: IdentityTransaction,
    userId: string,
    eventType: 'IDENTITY_INVITATION_EMAIL' | 'IDENTITY_PASSWORD_RESET_EMAIL',
  ): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      UPDATE outbox_messages SET status = 'CANCELLED',
        lease_owner = NULL, lease_until = NULL
      WHERE aggregate_id = ${userId}::uuid AND event_type = ${eventType}
        AND status IN ('PENDING', 'RETRY_WAIT')
      RETURNING id
    `;
    for (const row of rows) {
      await tx.$executeRaw`
        UPDATE notification_deliveries SET status = 'CANCELLED', updated_at = NOW()
        WHERE outbox_message_id = ${row.id}::uuid AND status IN ('PENDING', 'RETRY_WAIT')
      `;
    }
  }

  private async issueInvitation(
    tx: IdentityTransaction,
    user: IdentityUserRow,
    actorId: string | null,
  ) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + invitationTtlHours() * 60 * 60 * 1000);
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO user_invitations (user_id, email_normalized, token_hash, expires_at, created_by_user_id)
      VALUES (${user.id}::uuid, ${user.normalized_email}, ${tokenDigest(token)}, ${expiresAt}, ${actorId}::uuid)
      RETURNING id
    `;
    const invitationId = rows[0]?.id as string | undefined;
    if (!invitationId) throw new ConflictException({ code: 'INVITATION_CREATE_FAILED' });
    await this.enqueueIdentityEmail(
      tx,
      user.id,
      user.email,
      'IDENTITY_INVITATION',
      token,
      expiresAt,
    );
    return { id: invitationId, expiresAt };
  }

  private async enqueueIdentityEmail(
    tx: IdentityTransaction,
    userId: string,
    email: string,
    template: 'IDENTITY_INVITATION' | 'PASSWORD_RESET',
    token: string,
    expiresAt: Date,
  ) {
    const envelope = sealIdentityDeliveryPayload({
      recipient: email,
      template,
      token,
      expiresAt: expiresAt.toISOString(),
    });
    const outboxId = randomUUID();
    const eventType =
      template === 'IDENTITY_INVITATION'
        ? 'IDENTITY_INVITATION_EMAIL'
        : 'IDENTITY_PASSWORD_RESET_EMAIL';
    await tx.$executeRaw`
      INSERT INTO outbox_messages (
        id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id,
        payload, status, available_at, created_at
      ) VALUES (
        ${outboxId}::uuid, ${`identity-delivery:${outboxId}`}, ${eventType}, 1, 'USER', ${userId}::uuid,
        ${JSON.stringify(envelope)}::jsonb, 'PENDING', NOW(), NOW()
      )
    `;
    await tx.$executeRaw`
      INSERT INTO notification_deliveries (
        outbox_message_id, recipient, recipient_normalized, channel, status, created_at, updated_at
      ) VALUES (
        ${outboxId}::uuid, ${email}, ${email.toLowerCase()}, 'EMAIL', 'PENDING', NOW(), NOW()
      )
    `;
  }

  private assertEmailDeliveryConfigured(): void {
    if (process.env.NODE_ENV !== 'production') return;
    const url = process.env.IDENTITY_EMAIL_DELIVERY_URL?.trim();
    const apiKey = process.env.IDENTITY_EMAIL_DELIVERY_API_KEY?.trim();
    if (!url || !apiKey) {
      throw new Error('Identity email delivery URL and API key must be configured in production');
    }
  }

  private requireIdempotencyKey(key: string | undefined): string {
    const value = key?.trim();
    if (!value || value.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    return value;
  }
  private rateLimitKey(): Buffer {
    const encoded = process.env.RATE_LIMIT_HMAC_KEY;
    if (!encoded) throw new Error('RATE_LIMIT_HMAC_KEY must be configured');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32)
      throw new Error('RATE_LIMIT_HMAC_KEY must be a base64-encoded 32-byte key');
    return key;
  }
  private async lockIdempotency(
    tx: IdentityTransaction,
    scope: string,
    key: string,
  ): Promise<void> {
    await tx.$queryRaw<Array<{ locked: number }>>`
      WITH lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + key}, 0))
      )
      SELECT 1::int AS locked FROM lock
    `;
  }
  private async findIdempotency(
    tx: IdentityTransaction,
    scope: string,
    key: string,
    requestHash: string,
  ): Promise<IdempotencyRow | null> {
    const rows = await tx.$queryRaw<IdempotencyRow[]>`
      SELECT request_hash, response_reference FROM idempotency_records
      WHERE scope = ${scope} AND idempotency_key = ${key} AND (expires_at IS NULL OR expires_at > NOW())
      FOR UPDATE
    `;
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash) {
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
    }
    return rows[0];
  }
  private async saveIdempotency(
    tx: IdentityTransaction,
    scope: string,
    key: string,
    requestHash: string,
    reference: string,
  ): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference)
      VALUES (${scope}, ${key}, ${requestHash}, ${reference}::uuid)
    `;
  }

  private async readInvitation(tx: IdentityTransaction, invitationId: string) {
    const rows = await tx.$queryRaw<Array<IdentityUserRow & { expires_at: Date }>>`
      SELECT u.id, u.email, u.normalized_email, u.display_name, u.status, i.expires_at
      FROM user_invitations i INNER JOIN users u ON u.id = i.user_id
      WHERE i.id = ${invitationId}::uuid
    `;
    const invitation = rows[0];
    if (!invitation) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
    return {
      id: invitation.id,
      email: invitation.email,
      displayName: invitation.display_name,
      status: invitation.status,
      invitationExpiresAt: invitation.expires_at,
    };
  }
}
