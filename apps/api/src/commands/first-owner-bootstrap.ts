import 'dotenv/config';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../modules/identity-access/audit/audit.service.js';
import { IdentityLifecycleService } from '../modules/identity-access/auth/identity-lifecycle.service.js';
import { PasswordHasher } from '../modules/identity-access/security/password-hasher.js';

function required(name: string, maxLength: number): string {
  const value = process.env[name]?.trim();
  if (!value || value.length > maxLength) throw new Error(`${name} is required`);
  return value;
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('First Owner bootstrap is blocked until independent Recovery Control Journal integration is available');
  }
  const email = required('FIRST_OWNER_EMAIL', 320);
  const displayName = required('FIRST_OWNER_DISPLAY_NAME', 160);
  const reason = required('FIRST_OWNER_BOOTSTRAP_REASON', 240);
  const operationReference = required('FIRST_OWNER_BOOTSTRAP_OPERATION_REFERENCE', 160);
  const installationReference = required('FIRST_OWNER_BOOTSTRAP_INSTALLATION_REFERENCE', 120);
  const actorReference = required('FIRST_OWNER_BOOTSTRAP_ACTOR_REFERENCE', 160);
  const expectedDatabase = required('FIRST_OWNER_BOOTSTRAP_EXPECTED_DATABASE', 120);
  const expectedDatabaseUser = required('FIRST_OWNER_BOOTSTRAP_EXPECTED_DATABASE_USER', 120);
  const prisma = new PrismaService();
  await prisma.$connect();
  try {
    const target = await prisma.$queryRaw<Array<{ database_name: string; database_user: string }>>`
      SELECT current_database() AS database_name, session_user::text AS database_user
    `;
    if (target[0]?.database_name !== expectedDatabase || target[0]?.database_user !== expectedDatabaseUser) {
      throw new Error('Connected database target or deployment database identity does not match the expected values');
    }
    const lifecycle = new IdentityLifecycleService(prisma, new AuditService(), new PasswordHasher());
    const owner = await lifecycle.bootstrapFirstOwner({
      email, displayName, reason, operationReference, installationReference, actorReference,
    });
    process.stdout.write(JSON.stringify({
      status: owner.status,
      userId: owner.id,
      invitationExpiresAt: owner.invitationExpiresAt.toISOString(),
      operationReference,
      installationReference,
      database: expectedDatabase,
      databaseUser: expectedDatabaseUser,
    }) + '\n');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(error => {
  process.stderr.write((error instanceof Error ? error.message : 'First Owner bootstrap failed') + '\n');
  process.exitCode = 1;
});
