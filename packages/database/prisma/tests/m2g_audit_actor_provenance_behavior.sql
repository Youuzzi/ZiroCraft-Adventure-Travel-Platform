-- M2G AuditEvent actor provenance behavior probes.
BEGIN;

DO $m2g_backfill$
BEGIN
  IF EXISTS (
    SELECT 1 FROM audit_events
    WHERE actor_user_id IS NOT NULL AND actor_type IS DISTINCT FROM 'HUMAN'
  ) THEN
    RAISE EXCEPTION 'M2G failed: provable historical User actors were not backfilled as HUMAN';
  END IF;

  IF EXISTS (
    SELECT 1 FROM audit_events
    WHERE actor_user_id IS NULL AND actor_type IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'M2G failed: historical actor without actor_user_id was assigned inferred provenance';
  END IF;
END;
$m2g_backfill$;

DO $m2g_insert$
DECLARE
  rejected BOOLEAN;
BEGIN
  INSERT INTO audit_events (
    actor_type, actor_reference, action, entity_type, entity_id, outcome, created_at
  ) VALUES (
    'SYSTEM_WORKER', 'm2g.behavior-probe', 'M2G_BEHAVIOR_PROBE',
    'TEST', gen_random_uuid(), 'SUCCESS', NOW()
  );

  rejected := FALSE;
  BEGIN
    INSERT INTO audit_events (
      action, entity_type, entity_id, outcome, created_at
    ) VALUES (
      'M2G_MISSING_ACTOR', 'TEST', gen_random_uuid(), 'SUCCESS', NOW()
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'M2G failed: new AuditEvent without actor provenance was accepted';
  END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO audit_events (
      actor_type, action, entity_type, entity_id, outcome, created_at
    ) VALUES (
      'HUMAN', 'M2G_INVALID_HUMAN', 'TEST', gen_random_uuid(), 'SUCCESS', NOW()
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'M2G failed: HUMAN AuditEvent without actor_user_id was accepted';
  END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO audit_events (
      actor_type, actor_reference, action, entity_type, entity_id, outcome, created_at
    ) VALUES (
      'PROVIDER', '   ', 'M2G_INVALID_PROVIDER', 'TEST', gen_random_uuid(), 'SUCCESS', NOW()
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'M2G failed: blank non-human actor_reference was accepted';
  END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO audit_events (
      actor_type, actor_reference, action, entity_type, entity_id,
      subject_type, outcome, created_at
    ) VALUES (
      'SYSTEM_WORKER', 'm2g.behavior-probe', 'M2G_INVALID_SUBJECT_PAIR',
      'TEST', gen_random_uuid(), 'BOOKING', 'SUCCESS', NOW()
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'M2G failed: incomplete subject_type/subject_id pair was accepted';
  END IF;
END;
$m2g_insert$;

ROLLBACK;
