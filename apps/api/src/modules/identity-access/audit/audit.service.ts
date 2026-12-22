import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';

type AuditExecutor = Pick<PrismaService, '$executeRaw'>;

type AuditActor =
  | {
      actorType: 'HUMAN';
      actorUserId: string;
      actorReference?: null;
    }
  | {
      actorType: 'SYSTEM_WORKER' | 'PROVIDER' | 'BOOTSTRAP';
      actorUserId?: null;
      actorReference: string;
    };

export type AuditEventInput = AuditActor & {
  action: string;
  entityType: string;
  entityId: string;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILED';
  requestId: string;
  sourceIp?: string | undefined;
  userAgent?: string | undefined;
  reason?: string;
  legalBasisReference?: string;
  metadata?: Record<string, unknown>;
  beforeData?: unknown;
  afterData?: unknown;
};

const sensitiveKey = /(password|token|secret|recovery|evidence|identity|nik|email|phone|address|credential|authorization|cookie)/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 5) {
    return '[MAX_DEPTH]';
  }
  if (typeof value === 'string') {
    return value.length > 512 ? value.slice(0, 512) : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const safe: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (!sensitiveKey.test(key)) {
        safe[key] = sanitizeValue(child, depth + 1);
      }
    }
    return safe;
  }
  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  return undefined;
}

@Injectable()
export class AuditService {
  async record(executor: AuditExecutor, event: AuditEventInput): Promise<void> {
    const metadata = sanitizeValue(event.metadata ?? {}) as Record<string, unknown>;
    const serializedMetadata = JSON.stringify(metadata) ?? '{}';
    const beforeData = event.beforeData === undefined ? null : JSON.stringify(sanitizeValue(event.beforeData)) ?? 'null';
    const afterData = event.afterData === undefined ? null : JSON.stringify(sanitizeValue(event.afterData)) ?? 'null';
    if (serializedMetadata.length > 8_192 || (beforeData?.length ?? 0) > 8_192 || (afterData?.length ?? 0) > 8_192) {
      throw new Error('Audit metadata or change snapshot exceeds the allowed size');
    }

    const actorUserId =
      event.actorType === 'HUMAN' ? event.actorUserId : null;
    const actorReference =
      event.actorType === 'HUMAN' ? null : event.actorReference;
    if (
      actorReference !== null &&
      (actorReference.trim().length === 0 || actorReference.length > 160)
    ) {
      throw new Error('Audit actor reference is invalid');
    }

    await executor.$executeRaw`
      INSERT INTO audit_events (
        actor_type,
        actor_user_id,
        actor_reference,
        actor_display_name,
        action,
        entity_type,
        entity_id,
        outcome,
        request_id,
        reason,
        legal_basis_reference,
        source_ip,
        user_agent,
        before_data,
        after_data,
        metadata,
        created_at
      )
      VALUES (
        ${event.actorType},
        ${actorUserId}::uuid,
        ${actorReference},
        (SELECT display_name FROM users WHERE id = ${actorUserId}::uuid),
        ${event.action.slice(0, 120)},
        ${event.entityType.slice(0, 80)},
        ${event.entityId}::uuid,
        ${event.outcome},
        ${event.requestId.slice(0, 128)},
        ${event.reason?.slice(0, 240) ?? null},
        ${event.legalBasisReference?.slice(0, 240) ?? null},
        ${event.sourceIp ?? null}::inet,
        ${event.userAgent?.slice(0, 512) ?? null},
        ${beforeData}::jsonb,
        ${afterData}::jsonb,
        ${serializedMetadata}::jsonb,
        NOW()
      )
    `;
  }

  createRequestId(): string {
    return randomUUID();
  }
}
