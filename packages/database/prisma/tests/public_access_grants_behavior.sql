-- M2A public access grant schema/behavior probes.
BEGIN;

DO $m2a_catalog$
DECLARE
  booking_hash_check TEXT;
  request_hash_check TEXT;
  request_lifetime_check TEXT;
  request_open_guard TEXT;
  request_revoke_trigger TEXT;
BEGIN
  IF to_regclass('public.public_booking_access_grants') IS NULL OR to_regclass('public.public_private_trip_request_access_grants') IS NULL THEN
    RAISE EXCEPTION 'M2A failed: public access grant tables are missing';
  END IF;
  SELECT pg_get_constraintdef(oid) INTO booking_hash_check FROM pg_constraint WHERE conname = 'public_booking_access_grants_token_hash_length_ck';
  SELECT pg_get_constraintdef(oid) INTO request_hash_check FROM pg_constraint WHERE conname = 'public_private_trip_request_access_grants_token_hash_length_ck';
  SELECT pg_get_constraintdef(oid) INTO request_lifetime_check FROM pg_constraint WHERE conname = 'public_private_trip_request_access_grants_maximum_lifetime_ck';
  IF booking_hash_check IS NULL OR booking_hash_check NOT ILIKE '%octet_length(access_token_hash) = 32%'
     OR request_hash_check IS NULL OR request_hash_check NOT ILIKE '%octet_length(access_token_hash) = 32%'
     OR request_lifetime_check IS NULL OR request_lifetime_check NOT ILIKE '%180 days%' THEN
    RAISE EXCEPTION 'M2A failed: hash length or 180-day lifetime constraints are missing';
  END IF;
  IF to_regclass('public.public_private_trip_request_access_grants_one_active_per_request_uq') IS NULL
     OR to_regclass('public.public_booking_access_grants_expiry_revocation_idx') IS NULL
     OR to_regclass('public.public_private_trip_request_access_grants_expiry_revocation_idx') IS NULL THEN
    RAISE EXCEPTION 'M2A failed: active grant uniqueness or expiry indexes are missing';
  END IF;
  SELECT pg_get_functiondef('enforce_private_trip_request_access_grant_open()'::regprocedure) INTO request_open_guard;
  SELECT pg_get_functiondef('revoke_private_trip_request_access_grants_on_terminal_status()'::regprocedure) INTO request_revoke_trigger;
  IF request_open_guard NOT ILIKE '%CLOSED%' OR request_open_guard NOT ILIKE '%CONVERTED%'
     OR request_revoke_trigger NOT ILIKE '%CLOSED%' OR request_revoke_trigger NOT ILIKE '%CONVERTED%' THEN
    RAISE EXCEPTION 'M2A failed: terminal Request grant protections are missing';
  END IF;
END;
$m2a_catalog$;

CREATE TEMP TABLE m2a_hash_probe (
  access_token_hash BYTEA NOT NULL CHECK (octet_length(access_token_hash) = 32),
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL CHECK (expires_at > created_at)
);
INSERT INTO m2a_hash_probe VALUES (decode(repeat('ab', 32), 'hex'), NOW(), NOW() + INTERVAL '1 day');

DO $m2a_hash_behavior$
DECLARE rejected BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO m2a_hash_probe VALUES (decode(repeat('ab', 31), 'hex'), NOW(), NOW() + INTERVAL '1 day');
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2A failed: non-32-byte token digest was accepted'; END IF;
END;
$m2a_hash_behavior$;

DROP TABLE m2a_hash_probe;
ROLLBACK;
