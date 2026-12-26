-- M3C concurrent source-lock probe. Uses two independent PostgreSQL sessions.
CREATE EXTENSION IF NOT EXISTS dblink;

SELECT gen_random_uuid() AS actor_id,
       gen_random_uuid() AS booking_id,
       gen_random_uuid() AS obligation_id,
       gen_random_uuid() AS source_id,
       gen_random_uuid() AS record_a,
       gen_random_uuid() AS record_b,
       gen_random_uuid() AS idem_a,
       gen_random_uuid() AS idem_b
\gset

CREATE TEMP TABLE m3c_concurrency_fixture (
  actor_id UUID, booking_id UUID, obligation_id UUID, source_id UUID,
  record_a UUID, record_b UUID, idem_a UUID, idem_b UUID
);
INSERT INTO m3c_concurrency_fixture VALUES (
  :'actor_id'::uuid, :'booking_id'::uuid, :'obligation_id'::uuid, :'source_id'::uuid,
  :'record_a'::uuid, :'record_b'::uuid, :'idem_a'::uuid, :'idem_b'::uuid
);

SET session_replication_role = replica;
INSERT INTO users(id, email, normalized_email, display_name, password_hash, status)
VALUES (
  :'actor_id'::uuid,
  'm3c-concurrency-' || :'actor_id' || '@example.invalid',
  'm3c-concurrency-' || :'actor_id' || '@example.invalid',
  'M3C Concurrency Actor', 'fixture-password-hash', 'ACTIVE'
);
INSERT INTO payment_obligations(
  id, booking_id, obligation_code, currency, amount_due, payment_plan, status
) VALUES (
  :'obligation_id'::uuid, :'booking_id'::uuid,
  'M3C-CONCURRENT-' || left(:'obligation_id', 8), 'IDR', 100.00, 'FULL', 'PAID'
);
INSERT INTO payment_transactions(
  id, transaction_reference, payment_obligation_id, booking_id, payment_stage,
  amount, currency, received_at, recorded_by_user_id
) VALUES (
  :'source_id'::uuid, 'M3C-CONCURRENT-' || left(:'source_id', 20),
  :'obligation_id'::uuid, :'booking_id'::uuid, 'FULL', 100.00, 'IDR', NOW(), :'actor_id'::uuid
);
SET session_replication_role = origin;

INSERT INTO idempotency_records(id, scope, idempotency_key, request_hash, response_reference)
VALUES
  (:'idem_a'::uuid, 'm3c-concurrency', 'concurrent-a-' || :'idem_a', repeat('a',64), :'record_a'::uuid),
  (:'idem_b'::uuid, 'm3c-concurrency', 'concurrent-b-' || :'idem_b', repeat('b',64), :'record_b'::uuid);

DO $m3c_concurrency$
DECLARE
  fixture RECORD;
  statement_sql TEXT;
  inserted_id UUID;
  second_failed BOOLEAN := false;
  active_matches BIGINT;
BEGIN
  SELECT * INTO STRICT fixture FROM m3c_concurrency_fixture;

  PERFORM dblink_connect(
    'm3c_concurrent_a',
    format('dbname=%s user=%s', current_database(), session_user)
  );
  PERFORM dblink_connect(
    'm3c_concurrent_b',
    format('dbname=%s user=%s', current_database(), session_user)
  );
  PERFORM dblink_exec('m3c_concurrent_a', 'BEGIN');
  PERFORM dblink_exec('m3c_concurrent_b', 'BEGIN');

  statement_sql := format(
    'INSERT INTO reconciliation_records (
       id, source_type, payment_transaction_id, statement_provider,
       settlement_account_reference, statement_line_reference, reconciled_amount,
       currency, reconciled_at, reference_note, creation_channel,
       reconciled_by_user_id, idempotency_record_id
     ) VALUES (
       %L::uuid, %L, %L::uuid, %L, %L, %L, %L::numeric,
       %L, NOW(), %L, %L, %L::uuid, %L::uuid
     ) RETURNING id',
    fixture.record_a, 'PAYMENT_TRANSACTION', fixture.source_id,
    'BANK_TEST', 'M3C-CONCURRENT-SETTLEMENT', 'M3C-CONCURRENT-LINE-A',
    '60.00', 'IDR', 'M3C concurrent source match A', 'ADMIN',
    fixture.actor_id, fixture.idem_a
  );
  IF dblink_send_query('m3c_concurrent_a', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'M3C first concurrent insert could not be dispatched';
  END IF;
  SELECT id INTO inserted_id
  FROM dblink_get_result('m3c_concurrent_a') AS result(id UUID);
  IF inserted_id IS DISTINCT FROM fixture.record_a THEN
    RAISE EXCEPTION 'M3C first concurrent insert returned an unexpected record';
  END IF;
  -- Consume the terminal empty result before issuing COMMIT on this async connection.
  PERFORM result.id FROM dblink_get_result('m3c_concurrent_a') AS result(id UUID);

  statement_sql := format(
    'INSERT INTO reconciliation_records (
       id, source_type, payment_transaction_id, statement_provider,
       settlement_account_reference, statement_line_reference, reconciled_amount,
       currency, reconciled_at, reference_note, creation_channel,
       reconciled_by_user_id, idempotency_record_id
     ) VALUES (
       %L::uuid, %L, %L::uuid, %L, %L, %L, %L::numeric,
       %L, NOW(), %L, %L, %L::uuid, %L::uuid
     ) RETURNING id',
    fixture.record_b, 'PAYMENT_TRANSACTION', fixture.source_id,
    'BANK_TEST', 'M3C-CONCURRENT-SETTLEMENT', 'M3C-CONCURRENT-LINE-B',
    '60.00', 'IDR', 'M3C concurrent source match B', 'ADMIN',
    fixture.actor_id, fixture.idem_b
  );
  IF dblink_send_query('m3c_concurrent_b', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'M3C second concurrent insert could not be dispatched';
  END IF;

  -- Session A still owns the canonical source row lock. Session B must be waiting.
  PERFORM pg_sleep(0.2);
  IF dblink_is_busy('m3c_concurrent_b') <> 1 THEN
    RAISE EXCEPTION 'M3C second insert did not wait on the canonical source lock';
  END IF;

  PERFORM dblink_exec('m3c_concurrent_a', 'COMMIT');

  BEGIN
    SELECT id INTO inserted_id
    FROM dblink_get_result('m3c_concurrent_b') AS result(id UUID);
  EXCEPTION WHEN OTHERS THEN
    second_failed := true;
  END;
  BEGIN
    PERFORM result.id FROM dblink_get_result('m3c_concurrent_b') AS result(id UUID);
  EXCEPTION WHEN OTHERS THEN
    second_failed := true;
  END;
  PERFORM dblink_exec('m3c_concurrent_b', 'ROLLBACK');

  IF NOT second_failed THEN
    RAISE EXCEPTION 'M3C accepted two concurrent 60.00 matches against a 100.00 source';
  END IF;

  SELECT count(*) INTO active_matches
  FROM reconciliation_records
  WHERE payment_transaction_id = fixture.source_id
    AND statement_provider = 'BANK_TEST'
    AND settlement_account_reference = 'M3C-CONCURRENT-SETTLEMENT'
    AND NOT EXISTS (
      SELECT 1 FROM reconciliation_reversals rev
      WHERE rev.reconciliation_record_id = reconciliation_records.id
    );
  IF active_matches <> 1 THEN
    RAISE EXCEPTION 'M3C expected exactly one concurrent match, found %', active_matches;
  END IF;

  PERFORM dblink_disconnect('m3c_concurrent_a');
  PERFORM dblink_disconnect('m3c_concurrent_b');
END;
$m3c_concurrency$;

SET session_replication_role = replica;
DELETE FROM reconciliation_records
WHERE id IN (:'record_a'::uuid, :'record_b'::uuid);
DELETE FROM idempotency_records
WHERE id IN (:'idem_a'::uuid, :'idem_b'::uuid);
DELETE FROM payment_transactions WHERE id = :'source_id'::uuid;
DELETE FROM users WHERE id = :'actor_id'::uuid;
SET session_replication_role = origin;
DROP TABLE m3c_concurrency_fixture;
