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
  const email = required('FIRST_OWNER_EMAIL', 320);
  const displayName = required('FIRST_OWNER_DISPLAY_NAME', 160);
  const reason = required('FIRST_OWNER_BOOTSTRAP_REASON', 240);
  const prisma = new PrismaService();
  await prisma.$connect();
  try {
    const lifecycle = new IdentityLifecycleService(prisma, new AuditService(), new PasswordHasher());
    const owner = await lifecycle.bootstrapFirstOwner({ email, displayName, reason });
    process.stdout.write(JSON.stringify({
      status: owner.status,
      userId: owner.id,
      email: owner.email,
      displayName: owner.displayName,
      invitationExpiresAt: owner.invitationExpiresAt.toISOString(),
    }) + '\\n');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(error => {
  process.stderr.write((error instanceof Error ? error.message : 'First Owner bootstrap failed') + '\\n');
  process.exitCode = 1;
});
