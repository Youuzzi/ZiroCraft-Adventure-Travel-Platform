BEGIN;
DO $audit_events_append_only_behavior$
DECLARE event_id UUID := gen_random_uuid(); human_id UUID := gen_random_uuid(); update_rejected BOOLEAN := false; delete_rejected BOOLEAN := false;
BEGIN
  INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
  VALUES (human_id,'audit-actor-test@example.test','audit-actor-test@example.test','Aktor Snapshot Test','!','ACTIVE');
  INSERT INTO audit_events (
    id, actor_type, actor_user_id, actor_reference, action, entity_type, entity_id,
    outcome, request_id, reason, metadata, created_at
  ) VALUES (
    event_id, 'SYSTEM_WORKER', NULL, 'audit.append-only.behavior-test',
    'AUDIT_APPEND_ONLY_TEST', 'TEST_RECORD', gen_random_uuid(),
    'SUCCESS', gen_random_uuid()::text, 'Pengujian append-only AuditEvent', '{}'::jsonb, NOW()
  );
  BEGIN
    UPDATE audit_events SET reason = 'Perubahan yang tidak diizinkan' WHERE id = event_id;
  EXCEPTION WHEN OTHERS THEN update_rejected := true;
  END;
  IF NOT update_rejected THEN RAISE EXCEPTION 'AuditEvent UPDATE was not rejected'; END IF;
  BEGIN
    DELETE FROM audit_events WHERE id = event_id;
  EXCEPTION WHEN OTHERS THEN delete_rejected := true;
  END;
  IF NOT delete_rejected THEN RAISE EXCEPTION 'AuditEvent DELETE was not rejected'; END IF;
  IF NOT EXISTS (SELECT 1 FROM audit_events WHERE id = event_id AND reason = 'Pengujian append-only AuditEvent') THEN
    RAISE EXCEPTION 'AuditEvent changed or disappeared after rejected mutation';
  END IF;
  INSERT INTO audit_events (
    actor_type, actor_user_id, action, entity_type, entity_id, outcome, request_id, reason, metadata, created_at
  ) VALUES (
    'HUMAN', human_id, 'AUDIT_ACTOR_SNAPSHOT_TEST', 'TEST_RECORD', gen_random_uuid(),
    'SUCCESS', gen_random_uuid()::text, 'Uji snapshot nama akun aktor', '{}'::jsonb, NOW()
  );
  IF NOT EXISTS (SELECT 1 FROM audit_events WHERE actor_user_id = human_id AND actor_display_name = 'Aktor Snapshot Test') THEN
    RAISE EXCEPTION 'AuditEvent actor display name snapshot was not populated';
  END IF;
END;
$audit_events_append_only_behavior$;
ROLLBACK;
